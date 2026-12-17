import { connectDB } from "@/lib/db";
import { Attendance } from "@/lib/models/Attendance";
import { Enrollment } from "@/lib/models/Academic";
import { getSession } from "@/lib/auth/session";
import { fail, ok, handleApiError } from "@/lib/api";
import { dayStartInTz, formatHHMM, isValidCoord, shiftInfo } from "@/lib/attendance";
import { getPolicy } from "@/lib/attendance-server";
import { checkoutState, nextQrAction } from "@/lib/attendance-rules";

export async function GET() {
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    await connectDB();
    const { policy } = await getPolicy();
    const now = new Date();
    const date = dayStartInTz(now, policy.timezone);
    const record = await Attendance.findOne({ studentId: s.id, date }).populate("batchId", "name code");
    let batch: any = null;
    if (s.role === "student") {
      const enrollment = await Enrollment.findOne({ studentId: s.id, status: "active" }).sort({ createdAt: -1 }).populate("batchId", "name code");
      batch = enrollment?.batchId || null;
    }
    const shift = shiftInfo(now, policy);
    const hasCampusLocation = !!(policy.campus && isValidCoord(policy.campus.latitude, policy.campus.longitude));
    const checkout = checkoutState(record, now, policy.minWorkedMinutes, policy.timezone);
    return ok({
      record,
      batch,
      date,
      now: now.toISOString(),
      nextAction: nextQrAction(record),
      checkout,
      policy: {
        timezone: policy.timezone,
        shiftStart: policy.shiftStart,
        shiftEnd: policy.shiftEnd,
        shiftStartLabel: formatHHMM(policy.shiftStart),
        shiftEndLabel: formatHHMM(policy.shiftEnd),
        graceMinutes: policy.graceMinutes,
        minWorkedMinutes: policy.minWorkedMinutes,
        geofenceEnabled: policy.geofenceEnabled,
        hasCampusLocation,
        campusName: policy.campus?.name || null,
        geofenceRadiusMeters: policy.campus?.geofenceRadiusMeters || null,
      },
      shift,
    });
  } catch (e) { return handleApiError(e); }
}
