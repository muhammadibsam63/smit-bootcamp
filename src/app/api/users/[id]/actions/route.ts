import { NextRequest } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { User } from "@/lib/models/User";
import { EmailVerification, Invitation } from "@/lib/models/Identity";
import { PasswordReset } from "@/lib/models/PasswordReset";
import { getSession, revokeUserSessions } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/permissions";
import { fail, ok, handleApiError } from "@/lib/api";
import { audit, newCorrelationId } from "@/lib/audit";
import { SecurityEvent } from "@/lib/models/AuditLog";
import { generateOtp, hashOtp, generateToken, hashToken } from "@/lib/auth/tokens";
import { sendEmail, otpEmail, appBaseUrl, passwordResetEmail, invitationEmail } from "@/lib/email";
import { clientIp, consumeRateLimit } from "@/lib/rate-limit";
import { notifyUser } from "@/lib/notify";
import { Session } from "@/lib/models/Session";
import { Notification } from "@/lib/models/Communication";
import { QRChallenge } from "@/lib/models/AttendanceEvents";

const schema = z.object({
  action: z.enum(["suspend", "reactivate", "restore", "deactivate", "permanent_delete", "revoke_sessions", "resend_verification", "resend_invitation", "send_password_reset"]),
  confirmEmail: z.string().trim().optional(),
});

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ip = clientIp(req);
  const correlationId = newCorrelationId();
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    if (s.role !== "hr") return fail("Only HR can manage user accounts.", 403);
    const { id } = await params;
    const parsed = schema.safeParse(await req.json());
    if (!parsed.success) return fail("Unknown action", 400);
    const { action, confirmEmail } = parsed.data;

    await connectDB();
    const user = await User.findById(id);
    if (!user) return fail("User not found", 404);
    const opts = { correlationId, sourceModule: "users" };

    if (action === "resend_verification") {
      if (user.status !== "pending_verification" && user.status !== "verified") {
        return fail("This account is already verified. Send a password reset link instead.", 409);
      }
      const last = await EmailVerification.findOne({ userId: user._id }).sort({ createdAt: -1 });
      if (last && Date.now() - new Date(last.lastSentAt).getTime() < 60_000) {
        const wait = Math.ceil((60_000 - (Date.now() - new Date(last.lastSentAt).getTime())) / 1000);
        return fail(`Please wait ${wait} seconds before sending a new code.`, 429);
      }
      const otp = generateOtp();
      await EmailVerification.updateMany({ userId: user._id, consumedAt: { $exists: false } }, { $set: { expiresAt: new Date(Date.now() - 1000) } });
      const verification = await EmailVerification.create({
        userId: user._id,
        email: user.email,
        role: user.role,
        otpHash: hashOtp(otp),
        expiresAt: new Date(Date.now() + 10 * 60_000),
        lastSentAt: new Date(),
        deliveryStatus: "pending",
        createdBy: s.id,
        ip,
      });
      const link = `${appBaseUrl()}/activate?vid=${verification._id.toString()}`;
      const tpl = otpEmail(user.name, otp, user.role, link);
      const sent = await sendEmail({ to: user.email, subject: tpl.subject, html: tpl.html, text: tpl.text, kind: "email_verification" });
      verification.deliveryStatus = sent.ok ? "sent" : "failed";
      verification.deliveryId = sent.id;
      verification.deliveryError = sent.error;
      await verification.save();
      await audit(s, "email.verification_resent", "User", id, { delivered: sent.ok, verificationId: verification._id.toString() }, ip, opts);
      return ok({ sent: sent.ok, error: sent.ok ? undefined : sent.error, verificationId: verification._id.toString() });
    }

    if (action === "resend_invitation") {
      if (user.status !== "verified" && user.status !== "invited") {
        return fail("This account must verify its email before an activation link can be sent.", 409);
      }
      const rl = consumeRateLimit(`invite:${id}`, 5, 15 * 60_000);
      if (!rl.allowed) return fail(`Please wait ${rl.retryAfterSeconds} seconds before sending another invitation.`, 429);
      const last = await Invitation.findOne({ userId: user._id }).sort({ createdAt: -1 });
      if (last && Date.now() - new Date(last.createdAt).getTime() < 60_000) {
        const wait = Math.ceil((60_000 - (Date.now() - new Date(last.createdAt).getTime())) / 1000);
        return fail(`Please wait ${wait} seconds before sending a new invitation.`, 429);
      }
      await Invitation.updateMany({ userId: user._id, status: "pending" }, { $set: { status: "revoked" } });
      const token = generateToken(32);
      const invitation = await Invitation.create({
        userId: user._id,
        email: user.email,
        role: user.role,
        tokenHash: hashToken(token),
        expiresAt: new Date(Date.now() + 24 * 60 * 60_000),
        invitedBy: s.id as any,
        status: "pending",
        deliveryStatus: "pending",
      });
      const link = `${appBaseUrl()}/activate?token=${token}`;
      const tpl = invitationEmail(user.name, user.role, link);
      const sent = await sendEmail({ to: user.email, subject: tpl.subject, html: tpl.html, text: tpl.text, kind: "account_invitation" });
      invitation.deliveryStatus = sent.ok ? "sent" : "failed";
      invitation.deliveryId = sent.id;
      invitation.deliveryError = sent.error;
      await invitation.save();
      if (sent.ok) {
        user.status = "invited";
        await user.save();
      }
      await audit(s, "email.invitation_resent", "User", id, { delivered: sent.ok, invitationId: invitation._id.toString() }, ip, opts);
      return ok({ sent: sent.ok, error: sent.ok ? undefined : sent.error, invitationId: invitation._id.toString() });
    }

    if (action === "send_password_reset") {
      if (user.status !== "active") return fail("Activate the account first before sending a password reset.", 409);
      const rl = consumeRateLimit(`pwreset:hr:${id}`, 5, 15 * 60_000);
      if (!rl.allowed) return fail(`Please wait ${rl.retryAfterSeconds} seconds before sending another reset link.`, 429);
      const token = generateToken(32);
      await PasswordReset.updateMany({ userId: user._id, used: false }, { $set: { used: true } });
      await PasswordReset.create({ userId: user._id, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + 30 * 60_000) });
      const link = `${appBaseUrl()}/reset-password?token=${token}`;
      const tpl = passwordResetEmail(user.name, link);
      const sent = await sendEmail({ to: user.email, subject: tpl.subject, html: tpl.html, text: tpl.text, kind: "password_reset" });
      await audit(s, "password.reset_link_sent", "User", id, { delivered: sent.ok }, ip, opts);
      return ok({ sent: sent.ok, error: sent.ok ? undefined : sent.error });
    }

    if (action === "revoke_sessions") {
      const revoked = await revokeUserSessions(id);
      await audit(s, "user.sessions_revoked", "User", id, { revoked }, ip, opts);
      await SecurityEvent.create({ type: "sessions_revoked", userId: user._id, email: user.email, ip, metadata: { by: s.id, revoked } });
      return ok({ revoked });
    }

    if (action === "permanent_delete") {
      if (!hasPermission(s, "users.delete")) return fail("You do not have permission to permanently delete users.", 403);
      if (s.id === id) return fail("You cannot delete your own account.", 400);
      if (user.status !== "deactivated" && !user.deletedAt) {
        return fail("Remove (deactivate) the account first, then permanently delete it from the Deactivated tab.", 409);
      }
      if (!confirmEmail || confirmEmail.toLowerCase() !== user.email.toLowerCase()) {
        return fail("Type the user's exact email address to confirm permanent deletion.", 400);
      }
      if (user.role === "hr" && user.status === "active") {
        const count = await User.countDocuments({ role: "hr", status: "active", deletedAt: { $eq: null } });
        if (count <= 1) return fail("You cannot delete the last active HR administrator.", 409);
      }
      const snapshot = { name: user.name, email: user.email, role: user.role, status: user.status };
      // Cascade identity/session records; academic, attendance and audit history are preserved.
      const [sessions, verifications, invitations, resets, notifications, qr] = await Promise.all([
        Session.deleteMany({ userId: user._id }),
        EmailVerification.deleteMany({ userId: user._id }),
        Invitation.deleteMany({ userId: user._id }),
        PasswordReset.deleteMany({ userId: user._id }),
        Notification.deleteMany({ userId: user._id }),
        QRChallenge.deleteMany({ userId: user._id }),
      ]);
      await User.deleteOne({ _id: user._id });
      await audit(s, "user.permanently_deleted", "User", id, {
        ...snapshot,
        cascaded: {
          sessions: sessions.deletedCount || 0,
          verifications: verifications.deletedCount || 0,
          invitations: invitations.deletedCount || 0,
          passwordResets: resets.deletedCount || 0,
          notifications: notifications.deletedCount || 0,
          qrChallenges: qr.deletedCount || 0,
        },
      }, ip, opts);
      await SecurityEvent.create({ type: "account_permanently_deleted", userId: user._id, email: snapshot.email, ip, metadata: { by: s.id, role: snapshot.role } });
      return ok({ permanentlyDeleted: true, email: snapshot.email });
    }

    const isLastHr = user.role === "hr" && user.status === "active";
    if (isLastHr && (action === "suspend" || action === "deactivate")) {
      const count = await User.countDocuments({ role: "hr", status: "active", deletedAt: { $exists: false } });
      if (count <= 1) return fail("You cannot suspend or deactivate the last active HR administrator.", 409);
    }
    if (action === "suspend") {
      if (s.id === id) return fail("You cannot suspend your own account.", 400);
      user.status = "suspended";
      user.suspendedAt = new Date();
      await user.save();
      const revoked = await revokeUserSessions(id);
      await audit(s, "user.suspended", "User", id, { revoked }, ip, opts);
      await SecurityEvent.create({ type: "account_suspended", userId: user._id, email: user.email, ip, metadata: { by: s.id } });
      return ok({ status: user.status, sessionsRevoked: revoked });
    }
    if (action === "deactivate") {
      if (s.id === id) return fail("You cannot deactivate your own account.", 400);
      user.status = "deactivated";
      user.deactivatedAt = new Date();
      await user.save();
      const revoked = await revokeUserSessions(id);
      await audit(s, "user.deactivated", "User", id, { revoked }, ip, opts);
      await SecurityEvent.create({ type: "account_deactivated", userId: user._id, email: user.email, ip, metadata: { by: s.id } });
      return ok({ status: user.status, sessionsRevoked: revoked });
    }
    if (action === "reactivate" || action === "restore") {
      user.status = user.emailVerified ? "active" : "pending_verification";
      user.suspendedAt = undefined;
      user.deactivatedAt = undefined;
      user.deletedAt = undefined;
      await user.save();
      await audit(s, "user.reactivated", "User", id, { status: user.status }, ip, opts);
      if (user.status === "active") {
        await notifyUser(user._id.toString(), { title: "Account reactivated", body: "Your SMIT BOOTCAMP account has been reactivated. You can sign in again.", type: "account", email: true });
      }
      return ok({ status: user.status });
    }
    return fail("Unknown action", 400);
  } catch (e) {
    return handleApiError(e);
  }
}
