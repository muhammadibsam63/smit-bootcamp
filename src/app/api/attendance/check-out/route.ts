import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { Attendance } from "@/lib/models/Attendance";
import { AttendanceEvent } from "@/lib/models/AttendanceEvents";
import { getSession } from "@/lib/auth/session";
import { fail, ok, handleApiError } from "@/lib/api";
import { audit } from "@/lib/audit";
import { dayStartInTz, shiftInfo } from "@/lib/attendance";
import { checkLocation, getPolicy } from "@/lib/attendance-server";
import { attendanceSnapshot } from "@/lib/attendance-service";
import { canCheckOut, computeWorkedMinutes } from "@/lib/attendance-rules";

export async function POST(req: NextRequest) {
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    await connectDB();
    let body: any = {};
    try { body = await req.json(); } catch { /* empty body is fine */ }

    const { policy } = await getPolicy();
    const now = new Date();
    const date = dayStartInTz(now, policy.timezone);
    const existing = await Attendance.findOne({ studentId: s.id, date });
    const check = canCheckOut(existing, now, policy.minWorkedMinutes);
    if (!check.ok) return fail(check.reason || "You cannot check out now.", 400);

    const geo = checkLocation(policy, body);
    if (!geo.ok) return fail(geo.error, geo.status);

    const workedMinutes = computeWorkedMinutes(existing!.checkInAt!, now);
    const previous = attendanceSnapshot(existing);
    // Atomic: only one concurrent check-out can win.
    const item = await Attendance.findOneAndUpdate(
      { _id: existing!._id, $or: [{ checkOutAt: { $exists: false } }, { checkOutAt: null }] },
      { $set: { checkOutAt: now, checkOutGeo: geo.geo, workedMinutes } },
      { new: true }
    );
    if (!item) return fail("You have already checked out today.", 409);

    await AttendanceEvent.create({
      userId: s.id,
      attendanceId: item._id,
      batchId: item.batchId,
      date,
      type: "check_out",
      source: "self",
      previous,
      next: attendanceSnapshot(item),
    });
    await audit(s, "attendance.check_out", "Attendance", item._id.toString(), {
      date: date.toISOString().slice(0, 10),
      workedMinutes,
      gpsVerified: geo.geo.verified,
    });
    return ok({ item, gps: geo.geo, shift: shiftInfo(now, policy) });
  } catch (e) {
    return handleApiError(e);
  }
}
