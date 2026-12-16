import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { Attendance } from "@/lib/models/Attendance";
import { getSession } from "@/lib/auth/session";
import { fail, ok, handleApiError } from "@/lib/api";
import { audit } from "@/lib/audit";
import { dayStartInTz, shiftInfo } from "@/lib/attendance";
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
    const existing = await Attendance.findOne({ studentId: s.id, date });
    if (!existing?.checkInAt) return fail("You have not checked in today.", 400);
    if (existing.checkOutAt) return fail("You have already checked out today.", 409);

    const geo = checkLocation(policy, body);
    if (!geo.ok) return fail(geo.error, geo.status);

    const workedMinutes = Math.max(0, Math.round((now.getTime() - new Date(existing.checkInAt).getTime()) / 60000));
    existing.checkOutAt = now;
    existing.checkOutGeo = geo.geo;
    existing.workedMinutes = workedMinutes;
    await existing.save();

    await audit(s, "attendance.check_out", "Attendance", existing._id.toString(), { date: date.toISOString().slice(0, 10), workedMinutes, gpsVerified: geo.geo.verified });
    return ok({ item: existing, gps: geo.geo, shift: shiftInfo(now, policy) });
  } catch (e) { return handleApiError(e); }
}
