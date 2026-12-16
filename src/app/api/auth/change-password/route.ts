import { NextRequest } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { User } from "@/lib/models/User";
import { getSession } from "@/lib/auth/session";
import { hashPassword, passwordPolicy, verifyPassword } from "@/lib/auth/password";
import { fail, ok, handleApiError } from "@/lib/api";
import { audit } from "@/lib/audit";

export async function POST(req: NextRequest) {
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    const parsed = z.object({ currentPassword: z.string().min(1), newPassword: z.string().min(1) }).safeParse(await req.json());
    if (!parsed.success) return fail(parsed.error.issues[0]?.message || "Invalid input", 400);
    await connectDB();
    const user = await User.findById(s.id);
    if (!user) return fail("Not found", 404);
    const valid = await verifyPassword(user.passwordHash, parsed.data.currentPassword);
    if (!valid) return fail("Current password is incorrect.", 400);
    const policyErr = passwordPolicy(parsed.data.newPassword);
    if (policyErr) return fail(policyErr, 400);
    if (parsed.data.currentPassword === parsed.data.newPassword) return fail("New password must be different from the current password.", 400);
    user.passwordHash = await hashPassword(parsed.data.newPassword);
    await user.save();
    await audit(s, "auth.password_changed", "User", user._id.toString());
    return ok({ changed: true });
  } catch (e) { return handleApiError(e); }
}
