import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { Attendance } from "@/lib/models/Attendance";
import { AttendanceEvent } from "@/lib/models/AttendanceEvents";
import { Enrollment } from "@/lib/models/Academic";
import { User } from "@/lib/models/User";
import { getSession } from "@/lib/auth/session";
import { fail, ok, handleApiError } from "@/lib/api";
import { audit } from "@/lib/audit";
import { dayStartInTz, shiftInfo, tzDateKey } from "@/lib/attendance";
import { checkLocation, getPolicy } from "@/lib/attendance-server";
import { attendanceSnapshot } from "@/lib/attendance-service";
import { canCheckIn, evaluateCheckInStatus } from "@/lib/attendance-rules";

export async function POST(req: NextRequest) {
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    await connectDB();
    let body: any = {};
    try { body = await req.json(); } catch { /* empty body is fine */ }

    // Legacy QR token issued by HR/staff/mentor (kept for the old student scan page).
    let qrIssuer: string | null = null;
    let qrDate: string | null = null;
    let viaQr = false;
    if (body?.token) {
      try {
        const SECRET = new TextEncoder().encode(process.env.SESSION_SECRET || "dev-secret-change-me-in-production-please-32chars");
        const { jwtVerify } = await import("jose");
        const { payload } = await jwtVerify(body.token, SECRET);
        if (payload.type !== "attendance-qr") throw new Error("bad type");
        qrIssuer = String(payload.hrId || "");
        qrDate = String(payload.date || "");
        viaQr = true;
      } catch {
        return fail("Invalid or expired QR code. Ask HR to refresh it.", 400);
      }
    }

    const { policy } = await getPolicy();
    const now = new Date();
    if (viaQr) {
      if (!qrDate || qrDate !== tzDateKey(now, policy.timezone)) return fail("This QR code is for a different day. Ask HR to show today's QR code.", 400);
      const issuer = await User.findById(qrIssuer).select("role status deletedAt").lean();
      if (!issuer || issuer.status !== "active" || issuer.deletedAt || !["hr", "staff", "mentor"].includes(issuer.role)) return fail("This QR code is no longer valid. Ask HR to show a new QR code.", 400);
    }
    const date = dayStartInTz(now, policy.timezone);
    const shift = shiftInfo(now, policy);

    let batchId: any = undefined;
    if (s.role === "student") {
      const enrollment = await Enrollment.findOne({ studentId: s.id, status: "active" }).sort({ createdAt: -1 });
      if (!enrollment) return fail("No active enrollment found. Contact your mentor or staff.", 400);
      batchId = enrollment.batchId;
    }

    const existing = await Attendance.findOne({ studentId: s.id, date });
    const check = canCheckIn(existing);
    if (!check.ok) return fail(check.reason || "You have already checked in today.", 409);

    let geo: any;
    if (viaQr) {
      geo = { ok: true, geo: { verified: true, method: "qr", issuedBy: qrIssuer, at: now } };
    } else {
      const r = checkLocation(policy, body);
      if (!r.ok) return fail(r.error, r.status);
      geo = r;
    }

    const status = evaluateCheckInStatus(now, policy);
    const fields = {
      status,
      checkInAt: now,
      method: (viaQr ? "qr" : "self") as "self" | "manual" | "qr",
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
      source: viaQr ? "qr" : "self",
      previous: attendanceSnapshot(existing),
      next: attendanceSnapshot(item),
      correlationId: s.id,
    });
    await audit(s, "attendance.check_in", "Attendance", item._id.toString(), {
      date: date.toISOString().slice(0, 10),
      status,
      gpsVerified: geo.geo.verified,
      distanceMeters: geo.geo.distanceMeters,
      method: viaQr ? "qr" : "self",
    });
    return ok({ item, gps: geo.geo, shift }, 201);
  } catch (e) {
    return handleApiError(e);
  }
}
