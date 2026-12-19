import { NextRequest } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { User } from "@/lib/models/User";
import { PasswordReset } from "@/lib/models/PasswordReset";
import { hashPassword, passwordPolicy } from "@/lib/auth/password";
import { hashToken } from "@/lib/auth/tokens";
import { revokeUserSessions } from "@/lib/auth/session";
import { fail, ok, handleApiError } from "@/lib/api";
import { audit } from "@/lib/audit";
import { SecurityEvent } from "@/lib/models/AuditLog";
import { clientIp, consumeRateLimit } from "@/lib/rate-limit";

export async function POST(req: NextRequest) {
  const ip = clientIp(req);
  try {
    const rl = consumeRateLimit(`reset:${ip}`, 20, 10 * 60_000);
    if (!rl.allowed) return fail("Too many attempts. Try again later.", 429);
    const parsed = z.object({ token: z.string().min(10), password: z.string(), confirmPassword: z.string().optional() }).safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) return fail(parsed.error.issues[0]?.message || "Invalid input", 400);
    const { token, password } = parsed.data;
    if (parsed.data.confirmPassword !== undefined && parsed.data.confirmPassword !== password) {
      return fail("Passwords do not match.", 400);
    }
    await connectDB();
    const tokenHash = hashToken(token);
    const record = await PasswordReset.findOne({ tokenHash, used: false });
    if (!record || record.expiresAt.getTime() < Date.now()) return fail("Invalid or expired reset link.", 400);
    const user = await User.findById(record.userId);
    if (!user) return fail("User not found", 404);
    if (user.status !== "active") return fail("This account is not active. Contact HR.", 403);
    const policyErr = passwordPolicy(password, { email: user.email, name: user.name });
    if (policyErr) return fail(policyErr, 400);

    // Single-use, atomic consumption.
    const consumed = await PasswordReset.findOneAndUpdate(
      { _id: record._id, used: false, expiresAt: { $gt: new Date() } },
      { $set: { used: true } },
      { returnDocument: "after" }
    );
    if (!consumed) return fail("This reset link has already been used.", 409);

    user.passwordHash = await hashPassword(password);
    await user.save();
    // Invalidate all other outstanding reset tokens and every existing session.
    await PasswordReset.updateMany({ userId: user._id, used: false }, { $set: { used: true } });
    await revokeUserSessions(user._id.toString());

    await audit(null, "password.reset", "User", user._id.toString(), { role: user.role }, ip);
    await SecurityEvent.create({ type: "password_reset_completed", userId: user._id, email: user.email, ip });
    return ok({ reset: true });
  } catch (e) {
    return handleApiError(e);
  }
}
