import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { User } from "@/lib/models/User";
import { getSession } from "@/lib/auth/session";
import { fail, ok, handleApiError } from "@/lib/api";
import { audit } from "@/lib/audit";
import { z } from "zod";
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    const { id } = await params;
    await connectDB();
    if (s.role !== "hr" && s.id !== id) return fail("Forbidden", 403);
    const user = await User.findById(id).select("-passwordHash -mfaSecret");
    if (!user) return fail("Not found", 404);
    return ok(user);
  } catch (e) { return handleApiError(e); }
}
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    const { id } = await params;
    await connectDB();
    const user = await User.findById(id);
    if (!user) return fail("Not found", 404);
    const body = await req.json();
    if (s.role === "hr") {
      const allowed = z.object({ name: z.string().optional(), status: z.enum(["active","suspended","invited"]).optional(), permissions: z.array(z.string()).optional(), profile: z.any().optional(), role: z.enum(["hr","staff","mentor","student"]).optional() }).parse(body);
      Object.assign(user, allowed);
      await user.save();
      await audit(s, "user.updated", "User", id, allowed);
      return ok({ updated: true });
    }
    if (s.id !== id) return fail("Forbidden", 403);
    const allowed = z.object({ name: z.string().optional(), profile: z.any().optional(), preferences: z.any().optional() }).parse(body);
    if (allowed.name) user.name = allowed.name;
    if (allowed.profile) user.profile = { ...(user.profile || {}), ...allowed.profile };
    if (allowed.preferences) user.preferences = { ...(user.preferences || {}), ...allowed.preferences } as any;
    await user.save();
    return ok({ updated: true });
  } catch (e) { return handleApiError(e); }
}
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    if (s.role !== "hr") return fail("Forbidden", 403);
    const { id } = await params;
    await connectDB();
    await User.findByIdAndDelete(id);
    await audit(s, "user.deleted", "User", id);
    return ok({ deleted: true });
  } catch (e) { return handleApiError(e); }
}