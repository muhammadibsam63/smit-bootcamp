import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { User } from "@/lib/models/User";
import { verifyPassword } from "@/lib/auth/password";
import { createSession } from "@/lib/auth/session";
import { verifyMfa } from "@/lib/auth/mfa";
import { loginSchema } from "@/lib/validation";
import { fail, ok, handleApiError } from "@/lib/api";
import { SecurityEvent } from "@/lib/models/AuditLog";
const attempts = new Map<string, { count: number; reset: number }>();
function rateLimit(ip: string) { const now = Date.now(); const entry = attempts.get(ip); if (!entry || entry.reset < now) { attempts.set(ip, { count: 1, reset: now + 60_000 }); return true; } entry.count++; if (entry.count > 10) return false; return true; }
export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for") || "local";
  if (!rateLimit(ip)) return fail("Too many attempts. Try later.", 429);
  try {
    const body = await req.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) return fail(parsed.error.issues[0]?.message || "Invalid input", 400);
    const { email, password, mfaToken } = parsed.data;
    await connectDB();
    // One email can belong to more than one role. Find the account whose password matches.
    const candidates = await User.find({ email: email.toLowerCase() }).sort({ createdAt: 1 });
    if (candidates.length === 0) { await SecurityEvent.create({ type: "login_failed", ip, metadata: { email } }); return fail("Invalid credentials", 401); }
    let user: (typeof candidates)[number] | null = null;
    for (const candidate of candidates) {
      if (await verifyPassword(candidate.passwordHash, password)) { user = candidate; break; }
    }
    if (!user) { await SecurityEvent.create({ type: "login_failed", ip, metadata: { email } }); return fail("Invalid credentials", 401); }
    if (user.status !== "active") return fail("Account not active", 403);
    if (user.mfaEnabled) {
      if (!mfaToken) return fail("MFA token required", 401);
      if (!user.mfaSecret || !verifyMfa(user.mfaSecret, mfaToken)) return fail("Invalid MFA code", 401);
    }
    user.lastLoginAt = new Date(); await user.save();
    await createSession({ id: user._id.toString(), email: user.email, name: user.name, role: user.role, permissions: user.permissions }, { ip, userAgent: req.headers.get("user-agent") || undefined });
    return ok({ role: user.role, name: user.name });
  } catch (e) { return handleApiError(e); }
}
