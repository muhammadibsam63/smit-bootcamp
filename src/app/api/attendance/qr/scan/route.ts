import { NextRequest } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { Attendance } from "@/lib/models/Attendance";
import { QRChallenge, AttendanceEvent } from "@/lib/models/AttendanceEvents";
import { Enrollment } from "@/lib/models/Academic";
import { User } from "@/lib/models/User";
import { getSession } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/permissions";
import { fail, ok, handleApiError } from "@/lib/api";
import { parseQrPayload } from "@/lib/auth/tokens";
import { dayStartInTz } from "@/lib/attendance";
import { getPolicy } from "@/lib/attendance-server";
import { attendanceSnapshot } from "@/lib/attendance-service";
import { canCheckOut, computeWorkedMinutes, evaluateCheckInStatus, nextQrAction } from "@/lib/attendance-rules";
import { audit, newCorrelationId } from "@/lib/audit";
import { SecurityEvent } from "@/lib/models/AuditLog";
import { notifyUser } from "@/lib/notify";
import { clientIp, consumeRateLimit } from "@/lib/rate-limit";

async function failScan(reason: string, status: number, actorId: string, correlationId: string, ip: string, challengeHint?: string) {
  await SecurityEvent.create({ type: "qr_scan_failed", userId: actorId, ip, metadata: { reason, challengeHint } }).catch(() => {});
  await audit(null, "qr.scan_failed", "QRChallenge", challengeHint, { reason }, ip, { correlationId, sourceModule: "qr" }).catch(() => {});
  return fail(reason, status);
}

/** HR scanner endpoint: verifies a user's one-time QR and checks them in or out. */
export async function POST(req: NextRequest) {
  const ip = clientIp(req);
  const correlationId = newCorrelationId();
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    if (!hasPermission(s, "attendance.qr.scan")) return fail("You do not have permission to scan attendance QR codes.", 403);
    const rl = consumeRateLimit(`qr:scan:${s.id}:${ip}`, 90, 60_000);
    if (!rl.allowed) return fail("Too many scans. Please slow down and try again shortly.", 429);

    const parsed = z.object({ payload: z.string().min(5).max(300) }).safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) return fail("QR payload is missing or invalid.", 400);
    const parsedQr = parseQrPayload(parsed.data.payload);
    if (!parsedQr) return failScan("Invalid or modified QR code.", 400, s.id, correlationId, ip);

    await connectDB();
    const now = new Date();
    const challenge = await QRChallenge.findOne({ challenge: parsedQr.challenge });
    const hint = parsedQr.challenge.slice(0, 8);
    if (!challenge) return failScan("Invalid or modified QR code.", 400, s.id, correlationId, ip, hint);
    if (challenge.consumedAt) return failScan("This QR code has already been used.", 409, s.id, correlationId, ip, hint);
    if (challenge.revokedAt) return failScan("This QR code was replaced by a newer one. Ask the user to refresh.", 409, s.id, correlationId, ip, hint);
    if (challenge.expiresAt.getTime() <= now.getTime()) return failScan("QR code expired. Ask the user to refresh their QR code.", 410, s.id, correlationId, ip, hint);

    const user = await User.findById(challenge.userId);
    if (!user) return failScan("User account not found.", 404, s.id, correlationId, ip, hint);
    if (user.status !== "active" || user.deletedAt) return failScan("This account is not active. Attendance cannot be recorded.", 403, s.id, correlationId, ip, hint);

    const { policy } = await getPolicy();
    const date = dayStartInTz(now, policy.timezone);
    const existing = await Attendance.findOne({ studentId: user._id, date });
    const action = nextQrAction(existing);
    if (action === "complete") {
      return failScan("Attendance is already complete for today (checked in and out).", 409, s.id, correlationId, ip, hint);
    }
    if (action === "check_out") {
      const check = canCheckOut(existing, now, policy.minWorkedMinutes);
      if (!check.ok) return failScan(check.reason || "Check-out is not available yet.", 409, s.id, correlationId, ip, hint);
    }

    // Atomic one-time consumption. If two scanners race, exactly one update succeeds.
    const consumed = await QRChallenge.findOneAndUpdate(
      {
        _id: challenge._id,
        consumedAt: { $exists: false },
        revokedAt: { $exists: false },
        expiresAt: { $gt: now },
      },
      { $set: { consumedAt: now, consumedBy: s.id } },
      { returnDocument: "after" }
    );
    if (!consumed) return failScan("This QR code was already used or expired.", 409, s.id, correlationId, ip, hint);

    let batchId: any = user.batchId || existing?.batchId || undefined;
    if (user.role === "student") {
      const enrollment = await Enrollment.findOne({ studentId: user._id, status: "active" }).sort({ createdAt: -1 });
      if (enrollment) batchId = enrollment.batchId;
    }

    let item: any;
    let status: string;

    if (action === "check_in") {
      const checkInStatus: "present" | "late" = evaluateCheckInStatus(now, policy);
      status = checkInStatus;
      const fields = {
        status: checkInStatus,
        checkInAt: now,
        method: "qr" as const,
        markedBy: s.id,
        checkInGeo: { verified: true, method: "qr", issuedBy: s.id, at: now },
        ...(batchId ? { batchId } : {}),
      };
      if (existing) {
        item = await Attendance.findOneAndUpdate(
          { _id: existing._id, $or: [{ checkInAt: { $exists: false } }, { checkInAt: null }] },
          { $set: fields },
          { returnDocument: "after" }
        );
        if (!item) return fail("This user already checked in a moment ago.", 409);
      } else {
        try {
          item = await Attendance.create({ studentId: user._id, date, ...fields });
        } catch (e: any) {
          if (e?.code === 11000) return fail("This user already checked in a moment ago.", 409);
          throw e;
        }
      }
    } else {
      const check = canCheckOut(existing, now, policy.minWorkedMinutes);
      if (!check.ok) return fail(check.reason || "Check-out is not allowed.", 409);
      const workedMinutes = computeWorkedMinutes(existing!.checkInAt!, now);
      item = await Attendance.findOneAndUpdate(
        { _id: existing!._id, $or: [{ checkOutAt: { $exists: false } }, { checkOutAt: null }] },
        { $set: { checkOutAt: now, workedMinutes, checkOutGeo: { verified: true, at: now } } },
        { returnDocument: "after" }
      );
      if (!item) return fail("This user already checked out a moment ago.", 409);
      status = item.status;
    }

    await QRChallenge.updateOne(
      { _id: consumed._id },
      { $set: { result: { action, attendanceId: item._id, status, at: now } } }
    );

    await AttendanceEvent.create({
      userId: user._id,
      attendanceId: item._id,
      batchId: item.batchId,
      date,
      type: "qr_scan",
      source: "qr",
      previous: attendanceSnapshot(existing),
      next: attendanceSnapshot(item),
      actorId: s.id,
      correlationId,
    });
    await audit(
      s,
      "qr.scan_success",
      "User",
      user._id.toString(),
      { action, status, attendanceId: item._id.toString(), challengeHint: hint, scanner: s.id },
      ip,
      { correlationId, sourceModule: "qr" }
    );
    await notifyUser(user._id.toString(), {
      title: action === "check_in" ? "Attendance marked: checked in" : "Attendance marked: checked out",
      body:
        action === "check_in"
          ? `HR scanned your QR. You checked in at ${now.toLocaleTimeString("en-GB", { timeZone: policy.timezone, hour: "2-digit", minute: "2-digit" })}${status === "late" ? " (late)" : ""}.`
          : `HR scanned your QR. You checked out at ${now.toLocaleTimeString("en-GB", { timeZone: policy.timezone, hour: "2-digit", minute: "2-digit" })}.`,
      type: "attendance",
      link: "/student/attendance",
      email: false,
    });

    return ok({
      user: {
        id: user._id.toString(),
        name: user.name,
        email: user.email,
        role: user.role,
        avatarUrl: user.profile?.avatarUrl,
      },
      action,
      status,
      checkInAt: item.checkInAt,
      checkOutAt: item.checkOutAt,
      workedMinutes: item.workedMinutes,
      at: now,
    });
  } catch (e) {
    return handleApiError(e);
  }
}

/** Recent successful QR scans for the HR scanner history panel. */
export async function GET() {
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    if (!hasPermission(s, "attendance.qr.scan")) return fail("Forbidden", 403);
    await connectDB();
    const items = await QRChallenge.find({ consumedAt: { $exists: true } })
      .sort({ consumedAt: -1 })
      .limit(25)
      .populate("userId", "name email role profile")
      .populate("consumedBy", "name role")
      .lean();
    return ok({ items });
  } catch (e) {
    return handleApiError(e);
  }
}
