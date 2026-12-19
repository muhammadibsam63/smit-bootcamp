import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { Attendance } from "@/lib/models/Attendance";
import { AttendanceEvent } from "@/lib/models/AttendanceEvents";
import { Enrollment } from "@/lib/models/Academic";
import { getSession } from "@/lib/auth/session";
import { fail, ok, handleApiError } from "@/lib/api";
import { audit } from "@/lib/audit";
import { dayStartInTz, shiftInfo } from "@/lib/attendance";
import { checkLocation, getPolicy } from "@/lib/attendance-server";
import { attendanceSnapshot } from "@/lib/attendance-service";
import { canCheckIn, evaluateCheckInStatus, isWithinShiftWindow } from "@/lib/attendance-rules";
import { QR_EARLY_MINUTES, QR_LATE_GRACE_MINUTES } from "@/lib/attendance-qr";

export async function POST(req: NextRequest) {
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    await connectDB();
    let body: any = {};
    try { body = await req.json(); } catch { /* empty body is fine */ }

    // HR QR codes are validated and consumed only through /api/attendance/qr-token/scan.
    if (body?.token) return fail("Scan the QR code shown by HR with your phone camera to mark QR attendance.", 400);

    const { policy } = await getPolicy();
    const now = new Date();
    const date = dayStartInTz(now, policy.timezone);
    const shift = shiftInfo(now, policy);

    if (policy.enforceShiftWindow && !isWithinShiftWindow(now, policy, { earlyMinutes: QR_EARLY_MINUTES, lateMinutes: QR_LATE_GRACE_MINUTES })) {
      return fail(`Check-in is open during the shift only (${shift.startLabel} – ${shift.endLabel}).`, 409);
    }

    let batchId: any = undefined;
    if (s.role === "student") {
      if (!policy.manualAttendanceEnabled) return fail("Manual attendance is disabled by HR. Scan the attendance QR code instead.", 403);
      const enrollment = await Enrollment.findOne({ studentId: s.id, status: "active" }).sort({ createdAt: -1 });
      if (!enrollment) return fail("No active enrollment found. Contact your mentor or staff.", 400);
      batchId = enrollment.batchId;
    }

    const existing = await Attendance.findOne({ studentId: s.id, date });
    const check = canCheckIn(existing);
    if (!check.ok) return fail(check.reason || "You have already checked in today.", 409);

    const geo = checkLocation(policy, body);
    if (!geo.ok) return fail(geo.error, geo.status);

    const status = evaluateCheckInStatus(now, policy);
    const fields = {
      status,
      checkInAt: now,
      method: "self" as const,
      checkInGeo: geo.geo,
      ...(batchId ? { batchId } : {}),
    };

    let item;
    try {
      if (existing) {
        item = await Attendance.findOneAndUpdate(
          { _id: existing._id, $or: [{ checkInAt: { $exists: false } }, { checkInAt: null }] },
          { $set: fields },
          { returnDocument: "after" }
        );
      } else {
        item = await Attendance.create({ studentId: s.id, date, ...fields });
      }
    } catch (e: any) {
      if (e?.code === 11000) return fail("You have already checked in today.", 409);
      throw e;
    }
    if (!item) return fail("You have already checked in today.", 409);

    await AttendanceEvent.create({
      userId: s.id,
      attendanceId: item._id,
      batchId: item.batchId,
      date,
      type: "check_in",
      source: "self",
      previous: attendanceSnapshot(existing),
      next: attendanceSnapshot(item),
      correlationId: s.id,
    });
    await audit(s, "attendance.check_in", "Attendance", item._id.toString(), {
      date: date.toISOString().slice(0, 10),
      status,
      gpsVerified: geo.geo.verified,
      distanceMeters: geo.geo.distanceMeters,
      method: "self",
    });
    return ok({ item, gps: geo.geo, shift }, 201);
  } catch (e) {
    return handleApiError(e);
  }
}
