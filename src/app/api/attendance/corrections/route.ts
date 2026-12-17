import { NextRequest } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { Attendance } from "@/lib/models/Attendance";
import { AttendanceCorrection } from "@/lib/models/AttendancePolicy";
import { User } from "@/lib/models/User";
import { getSession } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/permissions";
import { fail, ok, handleApiError } from "@/lib/api";
import { dayStart } from "@/lib/attendance";
import { getPolicy } from "@/lib/attendance-server";
import { audit } from "@/lib/audit";
import { notifyUser } from "@/lib/notify";
import { attendanceSnapshot } from "@/lib/attendance-service";
import { clientIp, consumeRateLimit } from "@/lib/rate-limit";

export async function GET() {
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    await connectDB();
    const filter: Record<string, any> = {};
    const isHr = s.role === "hr" || hasPermission(s, "attendance.approve");
    if (!isHr) filter.userId = s.id;
    const items = await AttendanceCorrection.find(filter)
      .populate("userId", "name email role")
      .populate("reviewedBy", "name")
      .sort({ createdAt: -1 })
      .limit(300);
    return ok({ items });
  } catch (e) {
    return handleApiError(e);
  }
}

const schema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  kind: z.enum(["missing_check_in", "missing_check_out", "time_correction", "status_change"]),
  requestedStatus: z.enum(["present", "absent", "late", "leave", "half_day"]).optional(),
  requestedCheckInAt: z.string().optional(),
  requestedCheckOutAt: z.string().optional(),
  reason: z.string().min(5, "Explain the reason (at least 5 characters).").max(500),
  supportingDocumentUrl: z.string().max(500).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    const parsed = schema.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) return fail(parsed.error.issues[0]?.message || "Invalid input", 400);
    const d = parsed.data;
    if (!d.requestedCheckInAt && !d.requestedCheckOutAt && !d.requestedStatus) {
      return fail("Add at least one corrected time or status.", 400);
    }
    const rl = consumeRateLimit(`corr:create:${s.id}`, 8, 60 * 60_000);
    if (!rl.allowed) return fail(`You have sent many requests. Try again in ${Math.ceil(rl.retryAfterSeconds / 60)} minutes.`, 429);

    await connectDB();
    const { policy } = await getPolicy();
    const date = dayStart(d.date);
    const existing = await Attendance.findOne({ studentId: s.id, date });
    const item = await AttendanceCorrection.create({
      userId: s.id,
      date,
      kind: d.kind,
      requestedStatus: d.requestedStatus,
      requestedCheckInAt: d.requestedCheckInAt ? new Date(d.requestedCheckInAt) : undefined,
      requestedCheckOutAt: d.requestedCheckOutAt ? new Date(d.requestedCheckOutAt) : undefined,
      reason: d.reason,
      supportingDocumentUrl: d.supportingDocumentUrl || undefined,
      originalRecord: attendanceSnapshot(existing) || undefined,
    });
    await audit(s, "attendance.correction_requested", "AttendanceCorrection", item._id.toString(), { date: d.date, kind: d.kind, timezone: policy.timezone }, clientIp(req), { sourceModule: "corrections" });
    const hrs = await User.find({ role: "hr", status: "active" }).select("_id");
    for (const hr of hrs) {
      await notifyUser(hr._id.toString(), {
        title: "New attendance correction request",
        body: `${s.name} (${s.role}) requested a correction for ${d.date}.`,
        link: "/hr/attendance?tab=corrections",
        type: "correction",
        email: false,
      });
    }
    return ok({ item }, 201);
  } catch (e) {
    return handleApiError(e);
  }
}
