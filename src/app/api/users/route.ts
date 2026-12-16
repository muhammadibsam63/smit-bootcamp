import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { User } from "@/lib/models/User";
import { getSession } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/permissions";
import { createUserSchema } from "@/lib/validation";
import { hashPassword, passwordPolicy } from "@/lib/auth/password";
import { fail, ok, handleApiError } from "@/lib/api";
import { audit } from "@/lib/audit";
export async function GET(req: NextRequest) {
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    if (s.role !== "hr" && !hasPermission(s, "users.manage")) return fail("Forbidden", 403);
    await connectDB();
    const { searchParams } = new URL(req.url);
    const role = searchParams.get("role");
    const q = searchParams.get("q");
    const page = parseInt(searchParams.get("page") || "1");
    const limit = Math.min(parseInt(searchParams.get("limit") || "20"), 100);
    const filter: any = {};
    if (role) filter.role = role;
    if (q) filter.$or = [{ name: new RegExp(q, "i") }, { email: new RegExp(q, "i") }];
    const [items, total] = await Promise.all([User.find(filter).select("-passwordHash -mfaSecret").skip((page - 1) * limit).limit(limit).sort({ createdAt: -1 }), User.countDocuments(filter)]);
    return ok({ items, total, page, limit });
  } catch (e) { return handleApiError(e); }
}
export async function POST(req: NextRequest) {
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    if (s.role !== "hr") return fail("Forbidden", 403);
    const body = await req.json();
    const parsed = createUserSchema.safeParse(body);
    if (!parsed.success) return fail(parsed.error.issues[0]?.message || "Invalid input", 400);
    await connectDB();
    const { name, email, role, permissions, password } = parsed.data;
    const exists = await User.findOne({ email: email.toLowerCase(), role });
    if (exists) return fail(`A ${role} account with this email already exists`, 409);
    const pwd = password || ("Tmp" + Math.random().toString(36).slice(2, 10) + "A1!");
    const pErr = passwordPolicy(pwd);
    if (pErr) return fail(pErr, 400);
    const passwordHash = await hashPassword(pwd);
    const user = await User.create({ name, email: email.toLowerCase(), role, permissions: permissions || [], passwordHash, status: "active" });
    await audit(s, "user.created", "User", user._id.toString(), { role });
    return ok({ id: user._id.toString(), email: user.email, tempPassword: password ? undefined : pwd }, 201);
  } catch (e) { return handleApiError(e); }
}