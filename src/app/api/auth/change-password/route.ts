import { NextRequest } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { User } from "@/lib/models/User";
import { getSession, getCurrentSessionHash, revokeUserSessions } from "@/lib/auth/session";
import { hashPassword, passwordPolicy, verifyPassword } from "@/lib/auth/password";
import { fail, ok, handleApiError } from "@/lib/api";
import { audit } from "@/lib/audit";
import { SecurityEvent } from "@/lib/models/AuditLog";
import { clientIp, consumeRateLimit } from "@/lib/rate-limit";

export async function POST(req: NextRequest) {
  const ip = clientIp(req);
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    const rl = consumeRateLimit(`pwchange:${s.id}`, 10, 15 * 60_000);
    if (!rl.allowed) return fail("Too many attempts. Try again later.", 429);
    const parsed = z.object({ currentPassword: z.string().min(1), newPassword: z.string().min(1) }).safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) return fail(parsed.error.issues[0]?.message || "Invalid input", 400);
    await connectDB();
    const user = await User.findById(s.id);
    if (!user) return fail("Not found", 404);
    const valid = await verifyPassword(user.passwordHash, parsed.data.currentPassword);
    if (!valid) {
      await SecurityEvent.create({ type: "password_change_failed", userId: user._id, email: user.email, ip });
      return fail("Current password is incorrect.", 400);
    }
    const policyErr = passwordPolicy(parsed.data.newPassword, { email: user.email, name: user.name });
    if (policyErr) return fail(policyErr, 400);
    if (parsed.data.currentPassword === parsed.data.newPassword) return fail("New password must be different from the current password.", 400);
    user.passwordHash = await hashPassword(parsed.data.newPassword);
    await user.save();
    // Revoke every other session; keep this device signed in.
    const revoked = await revokeUserSessions(user._id.toString(), await getCurrentSessionHash());
    await audit(s, "auth.password_changed", "User", user._id.toString(), { otherSessionsRevoked: revoked }, ip);
    await SecurityEvent.create({ type: "password_changed", userId: user._id, email: user.email, ip });
    return ok({ changed: true, otherSessionsRevoked: revoked });
  } catch (e) {
    return handleApiError(e);
  }
}
