import { NextRequest } from "next/server";
import { z } from "zod";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { User } from "@/lib/models/User";
import { EmailVerification, Invitation } from "@/lib/models/Identity";
import { fail, ok, handleApiError } from "@/lib/api";
import { audit, newCorrelationId } from "@/lib/audit";
import { SecurityEvent } from "@/lib/models/AuditLog";
import { hashOtp, safeEqualHex, generateToken, hashToken } from "@/lib/auth/tokens";
import { sendEmail, invitationEmail, appBaseUrl } from "@/lib/email";
import { clientIp, consumeRateLimit } from "@/lib/rate-limit";

const schema = z.object({
  vid: z.string().min(1),
  otp: z.string().regex(/^\d{6}$/, "Enter the 6-digit code from your email."),
});

export async function POST(req: NextRequest) {
  const ip = clientIp(req);
  const correlationId = newCorrelationId();
  try {
    const body = await req.json().catch(() => ({}));
    const parsed = schema.safeParse(body);
    if (!parsed.success) return fail(parsed.error.issues[0]?.message || "Invalid input", 400);
    const { vid, otp } = parsed.data;

    const rl = consumeRateLimit(`verify:${ip}:${vid}`, 10, 10 * 60_000);
    if (!rl.allowed) return fail("Too many verification attempts. Try again later.", 429);

    await connectDB();
    if (!mongoose.isValidObjectId(vid)) return fail("This verification link is invalid. Ask HR to resend the code.", 400);
    const verification = await EmailVerification.findById(vid);
    if (!verification) return fail("This verification link is invalid. Ask HR to resend the code.", 400);
    if (verification.consumedAt) return fail("This code has already been used. Request a new code if needed.", 409);
    if (verification.expiresAt.getTime() < Date.now()) return fail("This code has expired. Request a new code.", 410);
    if (verification.attempts >= verification.maxAttempts) {
      return fail("Too many incorrect attempts. Request a new code.", 429);
    }
    if (!safeEqualHex(verification.otpHash, hashOtp(otp))) {
      await EmailVerification.updateOne({ _id: verification._id }, { $inc: { attempts: 1 } });
      await SecurityEvent.create({ type: "otp_failed", userId: verification.userId, email: verification.email, ip, metadata: { verificationId: vid } });
      const left = Math.max(0, verification.maxAttempts - (verification.attempts + 1));
      return fail(`Incorrect code. ${left} attempt${left === 1 ? "" : "s"} left.`, 400);
    }

    // Atomically consume the OTP so it can never be replayed.
    const consumed = await EmailVerification.findOneAndUpdate(
      { _id: verification._id, consumedAt: { $exists: false } },
      { $set: { consumedAt: new Date() } },
      { returnDocument: "after" }
    );
    if (!consumed) return fail("This code has already been used.", 409);

    const user = await User.findById(verification.userId);
    if (!user) return fail("Account not found.", 404);
    user.emailVerified = true;
    user.emailVerifiedAt = new Date();
    if (user.status === "pending_verification") user.status = "verified";

    // Issue a single-use invitation token (only its hash is stored).
    await Invitation.updateMany({ userId: user._id, status: "pending" }, { $set: { status: "revoked" } });
    const token = generateToken(32);
    const invitation = await Invitation.create({
      userId: user._id,
      email: user.email,
      role: user.role,
      tokenHash: hashToken(token),
      expiresAt: new Date(Date.now() + 24 * 60 * 60_000),
      invitedBy: verification.createdBy,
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
    if (sent.ok && user.status === "verified") user.status = "invited";
    await user.save();

    await audit(
      null,
      "email.verified",
      "User",
      user._id.toString(),
      { verificationId: vid, invitationId: invitation._id.toString(), invitationDelivered: sent.ok },
      ip,
      { correlationId, sourceModule: "identity" }
    );
    await SecurityEvent.create({ type: "email_verified", userId: user._id, email: user.email, ip });

    return ok({
      verified: true,
      emailSent: sent.ok,
      // The OTP already proved inbox ownership, so hand the single-use
      // activation token straight to this session: code -> set password,
      // without depending on a second email arriving.
      activationPath: `/activate?token=${token}`,
      message: "Email verified. Now create your password to finish activating your account.",
    });
  } catch (e) {
    return handleApiError(e);
  }
}
