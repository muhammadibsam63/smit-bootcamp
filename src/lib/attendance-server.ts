import { connectDB } from "@/lib/db";
import { Campus } from "@/lib/models/Academic";
import { AttendanceSettings } from "@/lib/models/AttendancePolicy";
import { DEFAULT_GRACE_MINUTES, DEFAULT_SHIFT_END, DEFAULT_SHIFT_START, DEFAULT_TZ, DEFAULT_GEOFENCE_RADIUS, DEFAULT_MIN_WORKED_MINUTES, haversineMeters, isValidCoord } from "@/lib/attendance";

export interface PolicyCampus {
  _id?: string;
  name: string;
  city?: string;
  address?: string;
  latitude?: number | null;
  longitude?: number | null;
  geofenceRadiusMeters: number;
}

export interface Policy {
  timezone: string;
  shiftStart: string;
  shiftEnd: string;
  graceMinutes: number;
  minWorkedMinutes: number;
  geofenceEnabled: boolean;
  enforceShiftWindow: boolean;
  manualAttendanceEnabled: boolean;
  campus: PolicyCampus | null;
}

export async function getPolicy(): Promise<{ settingsDoc: any; policy: Policy }> {
  await connectDB();
  let settingsDoc: any = await AttendanceSettings.findOne({ key: "default" });
  if (!settingsDoc) {
    settingsDoc = await AttendanceSettings.create({ key: "default", timezone: DEFAULT_TZ, shiftStart: DEFAULT_SHIFT_START, shiftEnd: DEFAULT_SHIFT_END, graceMinutes: DEFAULT_GRACE_MINUTES, geofenceEnabled: false });
  }
  let campusDoc: any = settingsDoc.campusId ? await Campus.findById(settingsDoc.campusId) : null;
  if (!campusDoc) campusDoc = await Campus.findOne().sort({ createdAt: 1 });
  const campus: PolicyCampus | null = campusDoc
    ? { _id: campusDoc._id.toString(), name: campusDoc.name, city: campusDoc.city, address: campusDoc.address, latitude: campusDoc.latitude ?? null, longitude: campusDoc.longitude ?? null, geofenceRadiusMeters: campusDoc.geofenceRadiusMeters || DEFAULT_GEOFENCE_RADIUS }
    : null;
  return {
    settingsDoc,
    policy: {
      timezone: settingsDoc.timezone || DEFAULT_TZ,
      shiftStart: settingsDoc.shiftStart || DEFAULT_SHIFT_START,
      shiftEnd: settingsDoc.shiftEnd || DEFAULT_SHIFT_END,
      graceMinutes: settingsDoc.graceMinutes ?? DEFAULT_GRACE_MINUTES,
      minWorkedMinutes: settingsDoc.minWorkedMinutes ?? DEFAULT_MIN_WORKED_MINUTES,
      geofenceEnabled: !!settingsDoc.geofenceEnabled,
      enforceShiftWindow: !!settingsDoc.enforceShiftWindow,
      manualAttendanceEnabled: settingsDoc.manualAttendanceEnabled !== false,
      campus,
    },
  };
}

export type GeoCheck =
  | { ok: true; geo: { latitude?: number; longitude?: number; accuracy?: number; distanceMeters?: number; verified: boolean; at: Date } }
  | { ok: false; status: number; error: string };

/**
 * Validate submitted location evidence against the configured campus geofence.
 * When the geofence is disabled, location is recorded (if shared) but not required.
 */
export function checkLocation(policy: Policy, input: { latitude?: unknown; longitude?: unknown; accuracy?: unknown } | null | undefined): GeoCheck {
  const lat = typeof input?.latitude === "number" ? input.latitude : undefined;
  const lng = typeof input?.longitude === "number" ? input.longitude : undefined;
  const acc = typeof input?.accuracy === "number" && Number.isFinite(input.accuracy) ? Math.round(input.accuracy) : undefined;
  const hasCoords = isValidCoord(lat, lng);
  const campus = policy.campus;

  if (!policy.geofenceEnabled) {
    let distanceMeters: number | undefined;
    if (hasCoords && campus && isValidCoord(campus.latitude, campus.longitude)) {
      distanceMeters = haversineMeters(lat as number, lng as number, campus.latitude as number, campus.longitude as number);
    }
    return { ok: true, geo: { latitude: hasCoords ? lat : undefined, longitude: hasCoords ? lng : undefined, accuracy: acc, distanceMeters, verified: false, at: new Date() } };
  }

  if (!campus || !isValidCoord(campus.latitude, campus.longitude)) {
    return { ok: false, status: 409, error: "Campus location is not configured yet. Contact HR." };
  }
  if (!hasCoords) {
    return { ok: false, status: 400, error: "Location is required. Allow location access and try again." };
  }
  if (acc !== undefined && acc > 300) {
    return { ok: false, status: 400, error: `Location accuracy is too low (±${acc} m). Move to an open area and try again.` };
  }
  const distanceMeters = haversineMeters(lat as number, lng as number, campus.latitude as number, campus.longitude as number);
  const radius = campus.geofenceRadiusMeters || DEFAULT_GEOFENCE_RADIUS;
  if (distanceMeters > radius) {
    return { ok: false, status: 422, error: `You are ${distanceMeters} m away from ${campus.name}. You must be within ${radius} m to mark attendance.` };
  }
  return { ok: true, geo: { latitude: lat, longitude: lng, accuracy: acc, distanceMeters, verified: true, at: new Date() } };
}
