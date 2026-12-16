import { NextRequest } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { User } from "@/lib/models/User";
import { PasswordReset } from "@/lib/models/Permission";
import { hashPassword, passwordPolicy } from "@/lib/auth/password";
import { fail, ok, handleApiError } from "@/lib/api";
import crypto from "crypto";
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { token, password } = z.object({ token: z.string(), password: z.string() }).parse(body);
    const policyErr = passwordPolicy(password);
    if (policyErr) return fail(policyErr, 400);
    await connectDB();
    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
    const record = await PasswordReset.findOne({ tokenHash, used: false });
    if (!record || record.expiresAt < new Date()) return fail("Invalid or expired token", 400);
    const user = await User.findById(record.userId);
    if (!user) return fail("User not found", 404);
    user.passwordHash = await hashPassword(password);
    await user.save();
    record.used = true;
    await record.save();
    return ok({ reset: true });
  } catch (e) { return handleApiError(e); }
}