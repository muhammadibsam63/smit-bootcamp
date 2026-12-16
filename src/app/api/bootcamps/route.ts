import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { Bootcamp } from "@/lib/models/Academic";
import { getSession } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/permissions";
import { bootcampSchema } from "@/lib/validation";
import { fail, ok, handleApiError } from "@/lib/api";
import { audit } from "@/lib/audit";
export async function GET(req: NextRequest) {
  try {
    await connectDB();
    const { searchParams } = new URL(req.url);
    const status = searchParams.get("status");
    const filter: any = {};
    if (status) filter.status = status;
    const s = await getSession();
    if (!s || s.role === "student") filter.status = "published";
    const items = await Bootcamp.find(filter).sort({ createdAt: -1 }).limit(100);
    return ok({ items });
  } catch (e) { return handleApiError(e); }
}
export async function POST(req: NextRequest) {
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    if (s.role !== "hr" && !hasPermission(s, "academic.manage")) return fail("Forbidden", 403);
    const body = await req.json();
    const parsed = bootcampSchema.safeParse(body);
    if (!parsed.success) return fail(parsed.error.issues[0]?.message || "Invalid input", 400);
    await connectDB();
    const item = await Bootcamp.create(parsed.data);
    await audit(s, "bootcamp.created", "Bootcamp", item._id.toString());
    return ok(item, 201);
  } catch (e) { return handleApiError(e); }
}