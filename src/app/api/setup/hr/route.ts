import { NextRequest } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { User } from "@/lib/models/User";
import { hashPassword, passwordPolicy } from "@/lib/auth/password";
import { fail, ok, handleApiError } from "@/lib/api";
export async function POST(req: NextRequest) {
  try {
    const setupToken = process.env.HR_SETUP_TOKEN;
    if (!setupToken) return fail("HR_SETUP_TOKEN not configured", 503);
    const auth = req.headers.get("x-setup-token");
    if (auth !== setupToken) return fail("Forbidden", 403);
    await connectDB();
    const existing = await User.findOne({ role: "hr" });
    if (existing) return fail("HR already provisioned", 409);
    const body = await req.json();
    const parsed = z.object({ name: z.string().min(2), email: z.string().email(), password: z.string() }).parse(body);
    const policyErr = passwordPolicy(parsed.password);
    if (policyErr) return fail(policyErr, 400);
    const passwordHash = await hashPassword(parsed.password);
    const user = await User.create({ name: parsed.name, email: parsed.email.toLowerCase(), passwordHash, role: "hr", permissions: [], status: "active" });
    return ok({ id: user._id.toString(), email: user.email });
  } catch (e) { return handleApiError(e); }
}