import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { User } from "@/lib/models/User";
import { verifyPassword } from "@/lib/auth/password";
import { createSession } from "@/lib/auth/session";
import { verifyMfa } from "@/lib/auth/mfa";
import { loginSchema } from "@/lib/validation";
import { fail, ok, handleApiError } from "@/lib/api";
import { SecurityEvent } from "@/lib/models/AuditLog";
import { clientIp, consumeRateLimit } from "@/lib/rate-limit";
import { portalMismatchMessage, roleAllowedInPortal } from "@/lib/portal";

export async function POST(req: NextRequest) {
  const ip = clientIp(req);
  try {
    const body = await req.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) return fail(parsed.error.issues[0]?.message || "Invalid input", 400);
    const { email, password, mfaToken, portal } = parsed.data;
    const normalized = email.toLowerCase().trim();

    const byIp = consumeRateLimit(`login:ip:${ip}`, 30, 5 * 60_000);
    if (!byIp.allowed) return fail("Too many login attempts. Try again later.", 429);
    const byAccount = consumeRateLimit(`login:acct:${ip}:${normalized}`, 10, 10 * 60_000);
    if (!byAccount.allowed) {
      await SecurityEvent.create({ type: "login_rate_limited", email: normalized, ip });
      return fail("Too many login attempts for this account. Try again later.", 429);
    }

    await connectDB();
    // One email can belong to more than one role (HR, Staff, Mentor). Pick the account whose password matches.
    const allCandidates = await User.find({ email: normalized }).sort({ createdAt: 1 });
    const candidates = portal ? allCandidates.filter((c) => roleAllowedInPortal(c.role, portal)) : allCandidates;
    if (candidates.length === 0) {
      await SecurityEvent.create({ type: "login_failed", email: normalized, ip, metadata: { reason: "unknown_account" } });
      return fail("Invalid email or password.", 401);
    }
    let user: (typeof candidates)[number] | null = null;
    for (const candidate of candidates) {
      if (candidate.passwordHash && (await verifyPassword(candidate.passwordHash, password))) {
        user = candidate;
        break;
      }
    }
    if (!user) {
      // Valid password on an account that belongs to the other portal: say so clearly.
      if (portal && allCandidates.length > candidates.length) {
        for (const other of allCandidates) {
          if (other.passwordHash && (await verifyPassword(other.passwordHash, password))) {
            await SecurityEvent.create({ type: "login_blocked", userId: other._id, email: normalized, ip, metadata: { reason: "wrong_portal", portal, role: other.role } });
            return fail(portalMismatchMessage(portal), 403);
          }
        }
      }
      await SecurityEvent.create({ type: "login_failed", email: normalized, ip, metadata: { reason: "bad_password" } });
      return fail("Invalid email or password.", 401);
    }
    if (user.status !== "active") {
      await SecurityEvent.create({ type: "login_blocked", userId: user._id, email: normalized, ip, metadata: { status: user.status } });
      if (user.status === "pending_verification" || user.status === "verified" || user.status === "invited") {
        return fail("Your account is not active yet. Complete email verification and password setup first.", 403);
      }
      return fail("This account is suspended or deactivated. Contact your HR administrator.", 403);
    }
    if (user.mfaEnabled) {
      if (!mfaToken) return fail("MFA token required", 401);
      if (!user.mfaSecret || !verifyMfa(user.mfaSecret, mfaToken)) {
        await SecurityEvent.create({ type: "login_mfa_failed", userId: user._id, email: normalized, ip });
        return fail("Invalid MFA code", 401);
      }
    }
    user.lastLoginAt = new Date();
    await user.save();
    await createSession(
      { id: user._id.toString(), email: user.email, name: user.name, role: user.role, permissions: user.permissions || [] },
      { ip, userAgent: req.headers.get("user-agent") || undefined }
    );
    await SecurityEvent.create({ type: "login_success", userId: user._id, email: normalized, ip, metadata: { role: user.role } });
    return ok({ role: user.role, name: user.name });
  } catch (e) {
    return handleApiError(e);
  }
}
