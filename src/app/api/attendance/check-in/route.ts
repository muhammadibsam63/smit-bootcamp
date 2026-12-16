import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { Attendance } from "@/lib/models/Attendance";
import { Enrollment } from "@/lib/models/Academic";
import { getSession } from "@/lib/auth/session";
import { fail, ok, handleApiError } from "@/lib/api";
import { audit } from "@/lib/audit";
import { dayStartInTz, minutesOfDayInTz, parseHHMM, shiftInfo } from "@/lib/attendance";
import { checkLocation, getPolicy } from "@/lib/attendance-server";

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
    const shift = shiftInfo(now, policy);

    let batchId: any = undefined;
    if (s.role === "student") {
      const enrollment = await Enrollment.findOne({ studentId: s.id, status: "active" }).sort({ createdAt: -1 });
      if (!enrollment) return fail("No active enrollment found. Contact your mentor or staff.", 400);
      batchId = enrollment.batchId;
    }

    const existing = await Attendance.findOne({ studentId: s.id, date });
    if (existing?.checkInAt) return fail("You have already checked in today.", 409);

    const geo = checkLocation(policy, body);
    if (!geo.ok) return fail(geo.error, geo.status);

    const status: "present" | "late" = minutesOfDayInTz(now, policy.timezone) > parseHHMM(policy.shiftStart) + policy.graceMinutes ? "late" : "present";
    const fields = { status, checkInAt: now, method: "self" as const, checkInGeo: geo.geo, ...(batchId ? { batchId } : {}) };
    const item = existing
      ? await Attendance.findByIdAndUpdate(existing._id, { $set: fields }, { new: true })
      : await Attendance.create({ studentId: s.id, date, ...fields });
    if (!item) return fail("Could not save attendance. Please try again.", 500);

    await audit(s, "attendance.check_in", "Attendance", item._id.toString(), { date: date.toISOString().slice(0, 10), status, gpsVerified: geo.geo.verified, distanceMeters: geo.geo.distanceMeters });
    return ok({ item, gps: geo.geo, shift }, 201);
  } catch (e) { return handleApiError(e); }
}
