import { NextRequest } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { Campus } from "@/lib/models/Academic";
import { getSession } from "@/lib/auth/session";
import { fail, ok, handleApiError } from "@/lib/api";
import { audit } from "@/lib/audit";
import { getPolicy } from "@/lib/attendance-server";
import { DEFAULT_GEOFENCE_RADIUS, isValidCoord } from "@/lib/attendance";

export async function GET() {
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    const { policy } = await getPolicy();
    return ok({ policy });
  } catch (e) { return handleApiError(e); }
}

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:MM (24-hour) time");
const schema = z.object({
  shiftStart: hhmm,
  shiftEnd: hhmm,
  graceMinutes: z.number().int().min(0).max(180),
  minWorkedMinutes: z.number().int().min(0).max(720).optional(),
  geofenceEnabled: z.boolean(),
  enforceShiftWindow: z.boolean().optional(),
  manualAttendanceEnabled: z.boolean().optional(),
  campus: z.object({
    name: z.string().min(2).max(120),
    city: z.string().max(80).optional(),
    address: z.string().max(200).optional(),
    latitude: z.number().nullable().optional(),
    longitude: z.number().nullable().optional(),
    geofenceRadiusMeters: z.number().int().min(20).max(5000),
  }),
});

export async function PATCH(req: NextRequest) {
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    if (s.role !== "hr") return fail("Forbidden", 403);
    const parsed = schema.safeParse(await req.json());
    if (!parsed.success) return fail(parsed.error.issues[0]?.message || "Invalid input", 400);
    const data = parsed.data;
    if (data.shiftStart === data.shiftEnd) return fail("Shift start and end must be different.", 400);
    if (data.geofenceEnabled && !isValidCoord(data.campus.latitude, data.campus.longitude)) {
      return fail("Set valid campus latitude and longitude before turning on GPS verification.", 400);
    }
    await connectDB();
    const { settingsDoc, policy } = await getPolicy();

    let campusId = settingsDoc.campusId;
    let campus = campusId ? await Campus.findById(campusId) : await Campus.findOne().sort({ createdAt: 1 });
    const campusFields = {
      name: data.campus.name, city: data.campus.city, address: data.campus.address,
      latitude: data.campus.latitude ?? undefined, longitude: data.campus.longitude ?? undefined,
      geofenceRadiusMeters: data.campus.geofenceRadiusMeters || DEFAULT_GEOFENCE_RADIUS,
    };
    if (campus) { Object.assign(campus, campusFields); await campus.save(); }
    else { campus = await Campus.create(campusFields); }
    campusId = campus._id;

    settingsDoc.timezone = "Asia/Karachi";
    settingsDoc.shiftStart = data.shiftStart;
    settingsDoc.shiftEnd = data.shiftEnd;
    settingsDoc.graceMinutes = data.graceMinutes;
    if (data.minWorkedMinutes !== undefined) settingsDoc.minWorkedMinutes = data.minWorkedMinutes;
    settingsDoc.geofenceEnabled = data.geofenceEnabled;
    if (data.enforceShiftWindow !== undefined) settingsDoc.enforceShiftWindow = data.enforceShiftWindow;
    if (data.manualAttendanceEnabled !== undefined) settingsDoc.manualAttendanceEnabled = data.manualAttendanceEnabled;
    settingsDoc.campusId = campusId;
    await settingsDoc.save();

    await audit(s, "attendance.policy_updated", "AttendanceSettings", settingsDoc._id.toString(), { shiftStart: data.shiftStart, shiftEnd: data.shiftEnd, graceMinutes: data.graceMinutes, minWorkedMinutes: settingsDoc.minWorkedMinutes, geofenceEnabled: data.geofenceEnabled, enforceShiftWindow: settingsDoc.enforceShiftWindow, campus: data.campus.name, radius: data.campus.geofenceRadiusMeters });

    const fresh = await getPolicy();
    return ok({ policy: fresh.policy, previousGeofence: policy.geofenceEnabled });
  } catch (e) { return handleApiError(e); }
}
