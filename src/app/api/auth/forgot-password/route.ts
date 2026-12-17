import { NextRequest } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { User } from "@/lib/models/User";
import { PasswordReset } from "@/lib/models/PasswordReset";
import { ok, handleApiError } from "@/lib/api";
import { generateToken, hashToken } from "@/lib/auth/tokens";
import { sendEmail, passwordResetEmail, appBaseUrl } from "@/lib/email";
import { clientIp, consumeRateLimit } from "@/lib/rate-limit";
import { SecurityEvent } from "@/lib/models/AuditLog";

export async function POST(req: NextRequest) {
  const ip = clientIp(req);
  try {
    const body = await req.json().catch(() => ({}));
    const parsed = z.object({ email: z.string().trim().email() }).safeParse(body);
    // Generic response in all cases to prevent account enumeration.
    const generic = ok({ message: "If an active account exists for this email, a reset link has been sent." });
    if (!parsed.success) return generic;
    const email = parsed.data.email.toLowerCase();

    const byIp = consumeRateLimit(`forgot:ip:${ip}`, 10, 15 * 60_000);
    const byEmail = consumeRateLimit(`forgot:email:${email}`, 5, 15 * 60_000);
    if (!byIp.allowed || !byEmail.allowed) return generic;

    await connectDB();
    // Find active accounts for this email (there can be more than one role). Send one link per active account.
    const users = await User.find({ email, status: "active" });
    for (const user of users) {
      const token = generateToken(32);
      await PasswordReset.updateMany({ userId: user._id, used: false }, { $set: { used: true } });
      await PasswordReset.create({ userId: user._id, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + 30 * 60_000) });
      const link = `${appBaseUrl()}/reset-password?token=${token}`;
      const tpl = passwordResetEmail(user.name, link);
      const sent = await sendEmail({ to: user.email, subject: tpl.subject, html: tpl.html, text: tpl.text, kind: "password_reset" });
      await SecurityEvent.create({ type: "password_reset_requested", userId: user._id, email, ip, metadata: { delivered: sent.ok, role: user.role } });
    }
    return generic;
  } catch (e) {
    return handleApiError(e);
  }
}
