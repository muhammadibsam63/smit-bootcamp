import crypto from "crypto";
import { connectDB } from "@/lib/db";
import { Attendance } from "@/lib/models/Attendance";
import { AttendanceEvent, AttendanceQrSession } from "@/lib/models/AttendanceEvents";
import { Enrollment, Batch, Bootcamp } from "@/lib/models/Academic";
import { User } from "@/lib/models/User";
import { SecurityEvent } from "@/lib/models/AuditLog";
import type { SessionUser } from "@/lib/auth/session";
import { dayStartInTz, formatHHMM } from "@/lib/attendance";
import { getPolicy, type Policy } from "@/lib/attendance-server";
import { attendanceSnapshot } from "@/lib/attendance-service";
import {
  canCheckOut,
  computeWorkedMinutes,
  evaluateCheckInStatus,
  isWithinShiftWindow,
  nextQrAction,
} from "@/lib/attendance-rules";
import { audit, newCorrelationId } from "@/lib/audit";
import { notifyUser } from "@/lib/notify";

/** Lifetime of one HR attendance QR token. */
export const QR_TTL_SECONDS = 60;
/** Phases before the shift starts and after it ends where scans are allowed. */
export const QR_EARLY_MINUTES = 30;
export const QR_LATE_GRACE_MINUTES = 60;

const TOKEN_RE = /^[A-Za-z0-9_-]{32,128}$/;

export class QrFlowError extends Error {
  status: number;
  code: string;
  constructor(message: string, status = 400, code = "QR_ERROR") {
    super(message);
    this.name = "QrFlowError";
    this.status = status;
    this.code = code;
  }
}

/** Cryptographically random, URL-safe QR token. Contains no personal data. */
export function generateQrToken(): string {
  return crypto.randomBytes(32).toString("base64url");
}

export function isValidQrToken(token: unknown): boolean {
  return typeof token === "string" && TOKEN_RE.test(token);
}

/** Stable public student number derived from the account id. Never contains personal data. */
export function studentCode(id: string): string {
  return `SMIT-${String(id || "").replace(/[^a-zA-Z0-9]/g, "").slice(-6).toUpperCase()}`;
}

export function buildScanUrl(baseUrl: string, token: string): string {
  const base = baseUrl.replace(/\/$/, "");
  return `${base}/student/attendance/scan?token=${encodeURIComponent(token)}`;
}

export type SerializedQrSession = {
  id: string;
  url: string;
  status: "active" | "consumed" | "expired" | "replaced";
  issuedAt: string;
  expiresAt: string;
  ttlSeconds: number;
  issuer: string;
};

export function serializeQrSession(doc: any, baseUrl: string, issuerName = ""): SerializedQrSession {
  return {
    id: String(doc._id),
    url: buildScanUrl(baseUrl, doc.token),
    status: doc.status,
    issuedAt: new Date(doc.createdAt).toISOString(),
    expiresAt: new Date(doc.expiresAt).toISOString(),
    ttlSeconds: Math.max(10, Math.round((new Date(doc.expiresAt).getTime() - new Date(doc.createdAt || doc.expiresAt).getTime()) / 1000)) || QR_TTL_SECONDS,
    issuer: issuerName,
  };
}

/**
 * Replaces any active QR session of this issuer with a fresh random token.
 * Old tokens can no longer be used because their status becomes "replaced".
 */
export async function rotateQrSession(issuedBy: string, opts?: { ttlSeconds?: number; now?: Date }) {
  await connectDB();
  const now = opts?.now ?? new Date();
  const ttl = Math.min(600, Math.max(20, Math.round(opts?.ttlSeconds ?? QR_TTL_SECONDS)));
  await AttendanceQrSession.updateMany(
    { issuedBy, status: "active" },
    { $set: { status: "replaced", replacedAt: now } }
  );
  let doc: any = null;
  for (let attempt = 0; attempt < 3 && !doc; attempt++) {
    const token = generateQrToken();
    try {
      doc = await AttendanceQrSession.create({
        token,
        issuedBy,
        status: "active",
        expiresAt: new Date(now.getTime() + ttl * 1000),
      });
    } catch (e: any) {
      if (e?.code === 11000) continue;
      throw e;
    }
  }
  if (!doc) throw new Error("Could not create a QR session.");
  return doc;
}

/** Current state for the HR screen: latest session, today's counters and recent QR scans. */
export async function getQrState(input: { issuedBy: string; baseUrl: string; issuerName?: string }) {
  await connectDB();
  const { policy } = await getPolicy();
  const now = new Date();
  let session: any = await AttendanceQrSession.findOne({ issuedBy: input.issuedBy }).sort({ createdAt: -1 }).lean();
  let consumedBy: any = null;
  if (session && session.status === "active" && new Date(session.expiresAt).getTime() <= now.getTime()) {
    const updated = await AttendanceQrSession.findOneAndUpdate(
      { _id: session._id, status: "active" },
      { $set: { status: "expired" } },
      { returnDocument: "after" }
    ).lean();
    session = updated || { ...session, status: "expired" };
  }
  if (session?.consumedBy) {
    consumedBy = await User.findById(session.consumedBy).select("name role").lean();
  }
  const date = dayStartInTz(now, policy.timezone);
  const [events, records] = await Promise.all([
    AttendanceEvent.find({ date, source: "qr" })
      .sort({ createdAt: -1 })
      .limit(8)
      .populate("userId", "name role")
      .populate("batchId", "name code")
      .lean(),
    Attendance.find({ date }).select("status checkInAt checkOutAt").lean(),
  ]);
  const today = {
    checkIns: records.filter((r: any) => !!r.checkInAt).length,
    checkOuts: records.filter((r: any) => !!r.checkOutAt).length,
    present: records.filter((r: any) => r.status === "present").length,
    late: records.filter((r: any) => r.status === "late").length,
    absent: records.filter((r: any) => r.status === "absent").length,
  };
  const recent = events.map((e: any) => {
    const prev = e.previous || {};
    const next = e.next || {};
    const checkedInNow = e.type === "check_in" || (e.type === "qr_scan" && next.checkInAt && next.checkInAt !== prev.checkInAt && !next.checkOutAt);
    const batchRef = e.batchId && typeof e.batchId === "object" ? (e.batchId as any) : null;
    return {
      id: String(e._id),
      name: e.userId?.name || "Student",
      role: e.userId?.role || "student",
      studentId: e.userId?._id ? studentCode(String(e.userId._id)) : "—",
      batch: batchRef?.name || null,
      method: "qr",
      action: checkedInNow ? "check_in" : "check_out",
      status: next.status || null,
      at: e.createdAt ? new Date(e.createdAt).toISOString() : now.toISOString(),
    };
  });
  return {
    session: session ? serializeQrSession(session, input.baseUrl, input.issuerName) : null,
    consumed: session?.status === "consumed" && session?.consumedAt
      ? { at: new Date(session.consumedAt).toISOString(), by: consumedBy?.name || "Student" }
      : null,
    policy: {
      timezone: policy.timezone,
      shiftStart: policy.shiftStart,
      shiftEnd: policy.shiftEnd,
      shiftStartLabel: formatHHMM(policy.shiftStart),
      shiftEndLabel: formatHHMM(policy.shiftEnd),
      graceMinutes: policy.graceMinutes,
      minWorkedMinutes: policy.minWorkedMinutes,
      enforceShiftWindow: policy.enforceShiftWindow,
      qrTtlSeconds: QR_TTL_SECONDS,
    },
    today,
    recent,
    serverNow: now.toISOString(),
  };
}

async function scanFailed(
  user: SessionUser,
  ip: string | undefined,
  correlationId: string,
  reason: string,
  sessionHint?: string
): Promise<QrFlowError> {
  await SecurityEvent.create({ type: "qr_scan_failed", userId: user.id, ip, metadata: { reason, sessionHint } }).catch(() => {});
  await audit(null, "qr.scan_failed", "AttendanceQrSession", sessionHint, { reason, actorId: user.id }, ip, {
    correlationId,
    sourceModule: "qr",
  }).catch(() => {});
  return new QrFlowError(reason, 400);
}

export interface QrConsumeResult {
  action: "check_in" | "check_out";
  status: string;
  checkInAt: Date | null;
  checkOutAt: Date | null;
  workedMinutes: number | null;
  nextAction: "check_in" | "check_out" | "complete";
  nextSessionId: string;
  message: string;
  at: string;
  date: string;
  method: "qr";
  timezone: string;
  student: { name: string; studentId: string };
  batch: { name: string; code?: string };
  bootcamp: { name: string };
}

/**
 * Student scan workflow.
 * 1. Authenticate the student and validate the token format.
 * 2. Pre-check the session, account, enrollment, day state and policy.
 * 3. Consume the token atomically (single-use).
 * 4. Write the attendance record and audit trail. If the write fails, no success is returned.
 * 5. Rotate the issuer's QR session immediately so HR sees a fresh QR.
 * Invalid, duplicate or expired scans never rotate the QR.
 */
export async function consumeQrToken(input: { user: SessionUser; rawToken: string; ip?: string }): Promise<QrConsumeResult> {
  const { user, rawToken, ip } = input;
  const correlationId = newCorrelationId();

  if (user.role !== "student") {
    const err = await scanFailed(user, ip, correlationId, "Only students can scan the attendance QR code.");
    err.status = 403;
    throw err;
  }
  const token = typeof rawToken === "string" ? rawToken.trim() : "";
  if (!isValidQrToken(token)) {
    const err = await scanFailed(user, ip, correlationId, "Invalid QR code. Ask HR to display the attendance QR again.");
    err.status = 400;
    throw err;
  }

  await connectDB();
  const now = new Date();
  const { policy } = await getPolicy();
  const date = dayStartInTz(now, policy.timezone);
  const session: any = await AttendanceQrSession.findOne({ token }).lean();
  const hint = session ? String(session._id).slice(-6) : undefined;
  const failWith = async (message: string, status: number): Promise<QrFlowError> => {
    const err = await scanFailed(user, ip, correlationId, message, hint);
    err.status = status;
    return err;
  };

  if (!session) throw await failWith("Invalid QR code. Ask HR to display the attendance QR again.", 400);

  if (session.status === "consumed") {
    throw await failWith("This QR code was already used. Scan the new QR code shown by HR.", 409);
  }
  if (session.status === "replaced") {
    throw await failWith("This QR code was replaced by a newer one. Scan the current QR code shown by HR.", 409);
  }
  if (session.status === "expired" || new Date(session.expiresAt).getTime() <= now.getTime()) {
    if (session.status === "active") {
      await AttendanceQrSession.updateOne({ _id: session._id, status: "active" }, { $set: { status: "expired" } });
    }
    throw await failWith("This QR code has expired. Ask HR to generate a new QR code.", 410);
  }

  const issuer = await User.findById(session.issuedBy).select("role status deletedAt").lean();
  if (!issuer || issuer.status !== "active" || issuer.deletedAt || !["hr", "staff", "mentor"].includes(issuer.role)) {
    throw await failWith("This QR code is no longer valid. Ask HR to show a new QR code.", 403);
  }

  const student = await User.findById(user.id).select("role status deletedAt batchId name").lean();
  if (!student || student.role !== "student" || student.deletedAt) {
    throw await failWith("Your student account is not active. Attendance cannot be recorded.", 403);
  }
  if (student.status === "suspended") {
    throw await failWith("Your student account is suspended. Contact HR or your mentor.", 403);
  }
  if (student.status !== "active") {
    throw await failWith("Your student account is not active. Attendance cannot be recorded.", 403);
  }

  const enrollment: any = await Enrollment.findOne({ studentId: user.id, status: "active" })
    .sort({ createdAt: -1 })
    .populate("batchId")
    .lean();
  if (!enrollment) {
    throw await failWith("No active enrollment found. Contact your mentor or staff.", 403);
  }
  const batch: any = enrollment.batchId && typeof enrollment.batchId === "object"
    ? enrollment.batchId
    : enrollment.batchId
      ? await Batch.findById(enrollment.batchId).lean()
      : null;
  if (!batch || batch.status !== "active") {
    throw await failWith("No active batch assigned. Contact your mentor or staff.", 403);
  }
  const bootcamp: any = batch.bootcampId ? await Bootcamp.findById(batch.bootcampId).select("name").lean() : null;

  const existing = await Attendance.findOne({ studentId: user.id, date });
  const action = nextQrAction(existing);
  if (action === "complete") {
    throw await failWith("Attendance is already complete for today (check-in and check-out recorded).", 409);
  }
  if (action === "check_out") {
    const check = canCheckOut(existing, now, policy.minWorkedMinutes);
    if (!check.ok) throw await failWith(check.reason || "Check-out is not available yet.", 409);
  }
  if (policy.enforceShiftWindow && !isWithinShiftWindow(now, policy, { earlyMinutes: QR_EARLY_MINUTES, lateMinutes: QR_LATE_GRACE_MINUTES })) {
    throw await failWith(
      `Attendance scans are open during the shift only (${formatHHMM(policy.shiftStart)} – ${formatHHMM(policy.shiftEnd)}).`,
      409
    );
  }

  // Atomic single-use consumption: two students racing for the same token cannot both win.
  const consumed: any = await AttendanceQrSession.findOneAndUpdate(
    { _id: session._id, status: "active", expiresAt: { $gt: now } },
    { $set: { status: "consumed", consumedAt: now, consumedBy: user.id } },
    { returnDocument: "after" }
  );
  if (!consumed) {
    throw await failWith("This QR code was already used or expired. Scan the new QR code shown by HR.", 409);
  }

  const batchId = batch._id || student.batchId || (existing as any)?.batchId || undefined;
  let item: any = null;
  let status = "";

  try {
    if (action === "check_in") {
      const checkInStatus: "present" | "late" = evaluateCheckInStatus(now, policy);
      status = checkInStatus;
      const fields = {
        status: checkInStatus,
        checkInAt: now,
        method: "qr" as const,
        markedBy: session.issuedBy,
        checkInGeo: { verified: true, method: "qr", issuedBy: session.issuedBy, at: now },
        ...(batchId ? { batchId } : {}),
      };
      if (existing) {
        item = await Attendance.findOneAndUpdate(
          { _id: existing._id, $or: [{ checkInAt: { $exists: false } }, { checkInAt: null }] },
          { $set: fields },
          { returnDocument: "after" }
        );
        if (!item) throw new QrFlowError("You already checked in a moment ago.", 409, "DUPLICATE");
      } else {
        item = await Attendance.create({ studentId: user.id, date, ...fields });
      }
    } else {
      const workedMinutes = computeWorkedMinutes(existing!.checkInAt!, now);
      item = await Attendance.findOneAndUpdate(
        { _id: existing!._id, $or: [{ checkOutAt: { $exists: false } }, { checkOutAt: null }] },
        { $set: { checkOutAt: now, workedMinutes, checkOutGeo: { verified: true, method: "qr", at: now } } },
        { returnDocument: "after" }
      );
      if (!item) throw new QrFlowError("You already checked out a moment ago.", 409, "DUPLICATE");
      status = item.status;
    }
  } catch (e: any) {
    if (e?.code === 11000) {
      throw await failWith("You already checked in today.", 409);
    }
    if (e instanceof QrFlowError) {
      await scanFailed(user, ip, correlationId, e.message, hint).catch(() => {});
      throw e;
    }
    // The token stays consumed, so a failed write can never be replayed as a success.
    await scanFailed(user, ip, correlationId, "Attendance could not be saved. Please try again.", hint).catch(() => {});
    throw new Error("Attendance write failed");
  }
  if (!item) throw await failWith("Attendance could not be saved. Please try again.", 500);

  await AttendanceQrSession.updateOne(
    { _id: consumed._id },
    { $set: { result: { action, studentId: user.id, attendanceId: item._id, status, at: now } } }
  );

  await AttendanceEvent.create({
    userId: user.id,
    attendanceId: item._id,
    batchId: item.batchId,
    date,
    type: action,
    source: "qr",
    previous: attendanceSnapshot(existing),
    next: attendanceSnapshot(item),
    actorId: session.issuedBy,
    correlationId,
  });

  // Step 9: immediately issue the next single-use token for the same issuer.
  const nextSession = await rotateQrSession(String(session.issuedBy), { now: new Date() });

  await audit(
    user,
    action === "check_in" ? "attendance.qr_check_in" : "attendance.qr_check_out",
    "Attendance",
    item._id.toString(),
    {
      date: date.toISOString().slice(0, 10),
      status,
      action,
      method: "qr",
      sessionHint: hint,
      rotated: true,
    },
    ip,
    { correlationId, sourceModule: "qr" }
  );

  await notifyUser(user.id, {
    title: action === "check_in" ? "Attendance marked: checked in" : "Attendance marked: checked out",
    body:
      action === "check_in"
        ? `You checked in at ${now.toLocaleTimeString("en-GB", { timeZone: policy.timezone, hour: "2-digit", minute: "2-digit" })}${status === "late" ? " (late)" : ""}.`
        : `You checked out at ${now.toLocaleTimeString("en-GB", { timeZone: policy.timezone, hour: "2-digit", minute: "2-digit" })}.`,
    type: "attendance",
    link: "/student/attendance",
    email: false,
  });

  const nextAction = nextQrAction(item);
  return {
    action,
    status,
    checkInAt: item.checkInAt ?? null,
    checkOutAt: item.checkOutAt ?? null,
    workedMinutes: item.workedMinutes ?? null,
    nextAction,
    nextSessionId: String(nextSession._id),
    message:
      action === "check_in"
        ? `Checked in${status === "late" ? " (late)" : ""}. Your next scan will record check-out after the minimum working time.`
        : "Checked out successfully. Attendance is complete for today.",
    at: now.toISOString(),
    date: date.toISOString(),
    method: "qr",
    timezone: policy.timezone,
    student: { name: student.name || user.name, studentId: studentCode(user.id) },
    batch: { name: batch.name, code: batch.code },
    bootcamp: { name: bootcamp?.name || "" },
  };
}

export type { Policy };
