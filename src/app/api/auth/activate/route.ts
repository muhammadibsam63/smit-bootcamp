import { NextRequest } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { User } from "@/lib/models/User";
import { Invitation } from "@/lib/models/Identity";
import { ensureStudentEnrollment } from "@/lib/enrollment-repair";
import { hashPassword, passwordPolicy } from "@/lib/auth/password";
import { hashToken } from "@/lib/auth/tokens";
import { revokeUserSessions } from "@/lib/auth/session";
import { fail, ok, handleApiError } from "@/lib/api";
import { audit, newCorrelationId } from "@/lib/audit";
import { SecurityEvent } from "@/lib/models/AuditLog";
import { sendEmail, accountActivatedEmailHr } from "@/lib/email";
import { notifyUser } from "@/lib/notify";
import { clientIp, consumeRateLimit } from "@/lib/rate-limit";

/** Checks an activation token without consuming it. */
export async function GET(req: NextRequest) {
  try {
    const token = new URL(req.url).searchParams.get("token") || "";
    if (!token) return ok({ valid: false });
    await connectDB();
    const invitation = await Invitation.findOne({ tokenHash: hashToken(token), status: "pending" });
    if (!invitation || invitation.expiresAt.getTime() < Date.now()) return ok({ valid: false });
    const user = await User.findById(invitation.userId).select("name email role");
    if (!user) return ok({ valid: false });
    return ok({ valid: true, name: user.name, email: user.email, role: user.role, expiresAt: invitation.expiresAt });
  } catch (e) {
    return handleApiError(e);
  }
}

const schema = z.object({
  token: z.string().min(10, "Activation link is invalid."),
  password: z.string(),
  confirmPassword: z.string(),
});

/** Sets the user's own password and activates the account. */
export async function POST(req: NextRequest) {
  const ip = clientIp(req);
  const correlationId = newCorrelationId();
  try {
    const rl = consumeRateLimit(`activate:${ip}`, 15, 10 * 60_000);
    if (!rl.allowed) return fail("Too many attempts. Try again later.", 429);
    const parsed = schema.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) return fail(parsed.error.issues[0]?.message || "Invalid input", 400);
    const { token, password, confirmPassword } = parsed.data;
    if (password !== confirmPassword) return fail("Passwords do not match.", 400);

    await connectDB();
    const invitation = await Invitation.findOne({ tokenHash: hashToken(token) });
    if (!invitation || invitation.status !== "pending") return fail("This activation link is invalid or has already been used.", 400);
    if (invitation.expiresAt.getTime() < Date.now()) {
      invitation.status = "expired";
      await invitation.save();
      return fail("This activation link has expired. Ask HR to send a new invitation.", 410);
    }
    const user = await User.findById(invitation.userId);
    if (!user) return fail("Account not found.", 404);
    if (user.status === "suspended" || user.status === "deactivated") return fail("This account is not active. Contact HR.", 403);

    const policyErr = passwordPolicy(password, { email: user.email, name: user.name });
    if (policyErr) return fail(policyErr, 400);

    // Single-use, atomic consumption: two simultaneous requests cannot both succeed.
    const consumed = await Invitation.findOneAndUpdate(
      { _id: invitation._id, status: "pending", expiresAt: { $gt: new Date() } },
      { $set: { status: "accepted", usedAt: new Date(), acceptedAt: new Date() } },
      { returnDocument: "after" }
    );
    if (!consumed) return fail("This activation link is invalid or has already been used.", 409);

    user.passwordHash = await hashPassword(password);
    user.emailVerified = true;
    user.emailVerifiedAt = user.emailVerifiedAt || new Date();
    user.status = "active";
    user.deactivatedAt = undefined;
    user.suspendedAt = undefined;
    await user.save();
    await revokeUserSessions(user._id.toString());

    // If HR assigned a batch to a student, ensure the enrollment now that
    // the account is active. (The old $setOnInsert-only upsert left a
    // previously withdrawn enrollment withdrawn forever.)
    if (user.role === "student" && user.batchId) {
      await ensureStudentEnrollment(user, { mode: "hr_save", actor: null, ip });
    }

    await audit(
      null,
      "account.activated",
      "User",
      user._id.toString(),
      { role: user.role, invitationId: invitation._id.toString() },
      ip,
      { correlationId, sourceModule: "identity" }
    );
    await SecurityEvent.create({ type: "account_activated", userId: user._id, email: user.email, ip });
    await notifyUser(user._id.toString(), {
      title: "Welcome to SMIT BOOTCAMP",
      body: "Your account is active. You can now sign in with your email and the password you just created.",
      type: "account",
      email: false,
    });

    // Notify every active HR administrator in-app and by email.
    const hrs = await User.find({ role: "hr", status: "active" }).select("_id email name");
    for (const hr of hrs) {
      await notifyUser(hr._id.toString(), {
        title: "Account activated",
        body: `${user.name} (${user.role}) verified their email and activated their account.`,
        type: "account",
        link: "/hr/users",
        email: false,
      });
      const tpl = accountActivatedEmailHr(user.name, user.role, user.email);
      await sendEmail({ to: hr.email, subject: tpl.subject, html: tpl.html, kind: "hr_activation_notice" });
    }

    return ok({ activated: true, role: user.role });
  } catch (e) {
    return handleApiError(e);
  }
}
