import { NextRequest } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { AttendanceCorrection } from "@/lib/models/AttendancePolicy";
import { getSession } from "@/lib/auth/session";
import { fail, ok, handleApiError } from "@/lib/api";
import { dayStart } from "@/lib/attendance";
import { getPolicy } from "@/lib/attendance-server";
import { audit } from "@/lib/audit";

export async function GET() {
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    await connectDB();
    const filter: any = {};
    if (s.role !== "hr") filter.userId = s.id;
    const items = await AttendanceCorrection.find(filter)
      .populate("userId", "name email role")
      .populate("reviewedBy", "name")
      .sort({ createdAt: -1 })
      .limit(300);
    return ok({ items });
  } catch (e) { return handleApiError(e); }
}

const schema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  kind: z.enum(["missing_check_in", "missing_check_out", "time_correction"]),
  requestedCheckInAt: z.string().optional(),
  requestedCheckOutAt: z.string().optional(),
  reason: z.string().min(5).max(500),
});

export async function POST(req: NextRequest) {
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    const parsed = schema.safeParse(await req.json());
    if (!parsed.success) return fail(parsed.error.issues[0]?.message || "Invalid input", 400);
    const d = parsed.data;
    if (!d.requestedCheckInAt && !d.requestedCheckOutAt) return fail("Add at least one corrected time.", 400);
    await connectDB();
    const { policy } = await getPolicy();
    const item = await AttendanceCorrection.create({
      userId: s.id,
      date: dayStart(d.date),
      kind: d.kind,
      requestedCheckInAt: d.requestedCheckInAt ? new Date(d.requestedCheckInAt) : undefined,
      requestedCheckOutAt: d.requestedCheckOutAt ? new Date(d.requestedCheckOutAt) : undefined,
      reason: d.reason,
    });
    await audit(s, "attendance.correction_requested", "AttendanceCorrection", item._id.toString(), { date: d.date, kind: d.kind, timezone: policy.timezone });
    return ok({ item }, 201);
  } catch (e) { return handleApiError(e); }
}
