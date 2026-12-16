import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { Batch } from "@/lib/models/Academic";
import { getSession } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/permissions";
import { batchSchema } from "@/lib/validation";
import { fail, ok, handleApiError } from "@/lib/api";
import { audit } from "@/lib/audit";
export async function GET(req: NextRequest) {
  try {
    await connectDB();
    const s = await getSession();
    const { searchParams } = new URL(req.url);
    const bootcampId = searchParams.get("bootcampId");
    const filter: any = {};
    if (bootcampId) filter.bootcampId = bootcampId;
    if (s?.role === "mentor") filter.mentorIds = s.id;
    const items = await Batch.find(filter).sort({ createdAt: -1 }).limit(200);
    return ok({ items });
  } catch (e) { return handleApiError(e); }
}
export async function POST(req: NextRequest) {
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    if (s.role !== "hr" && !hasPermission(s, "academic.manage")) return fail("Forbidden", 403);
    const body = await req.json();
    const parsed = batchSchema.safeParse(body);
    if (!parsed.success) return fail(parsed.error.issues[0]?.message || "Invalid input", 400);
    await connectDB();
    const data: any = { ...parsed.data };
    if (data.startDate) data.startDate = new Date(data.startDate);
    if (data.endDate) data.endDate = new Date(data.endDate);
    const item = await Batch.create(data);
    await audit(s, "batch.created", "Batch", item._id.toString());
    return ok(item, 201);
  } catch (e) { return handleApiError(e); }
}