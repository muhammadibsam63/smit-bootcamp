import { NextRequest } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { User } from "@/lib/models/User";
import { getSession } from "@/lib/auth/session";
import { generateMfaSecret, verifyMfa } from "@/lib/auth/mfa";
import { fail, ok, handleApiError } from "@/lib/api";
import { audit } from "@/lib/audit";
import { SecurityEvent } from "@/lib/models/AuditLog";
import { clientIp } from "@/lib/rate-limit";

export async function GET() {
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    await connectDB();
    const user = await User.findById(s.id).select("mfaEnabled mfaSecret");
    return ok({ enabled: !!user?.mfaEnabled, pendingSetup: !!user?.mfaSecret && !user?.mfaEnabled });
  } catch (e) {
    return handleApiError(e);
  }
}

const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("setup") }),
  z.object({ action: z.literal("enable"), token: z.string().regex(/^\d{6}$/, "Enter the 6-digit code from your authenticator app.") }),
  z.object({ action: z.literal("disable"), token: z.string().regex(/^\d{6}$/, "Enter the 6-digit code from your authenticator app.") }),
]);

export async function POST(req: NextRequest) {
  const ip = clientIp(req);
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    const parsed = schema.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) return fail(parsed.error.issues[0]?.message || "Invalid input", 400);
    await connectDB();
    const user = await User.findById(s.id);
    if (!user) return fail("User not found", 404);

    if (parsed.data.action === "setup") {
      const { secret, uri } = generateMfaSecret(user.email);
      user.mfaSecret = secret;
      user.mfaEnabled = false;
      await user.save();
      return ok({ secret, uri });
    }
    if (!user.mfaSecret) return fail("Start MFA setup first.", 400);
    if (!verifyMfa(user.mfaSecret, parsed.data.token)) return fail("Invalid authenticator code.", 400);

    if (parsed.data.action === "enable") {
      user.mfaEnabled = true;
      await user.save();
      await audit(s, "security.mfa_enabled", "User", s.id, {}, ip);
      await SecurityEvent.create({ type: "mfa_enabled", userId: user._id, email: user.email, ip });
      return ok({ enabled: true });
    }
    user.mfaEnabled = false;
    user.mfaSecret = undefined;
    await user.save();
    await audit(s, "security.mfa_disabled", "User", s.id, {}, ip);
    await SecurityEvent.create({ type: "mfa_disabled", userId: user._id, email: user.email, ip });
    return ok({ enabled: false });
  } catch (e) {
    return handleApiError(e);
  }
}
