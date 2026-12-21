import crypto from "crypto";
import { connectDB } from "@/lib/db";
import { Attendance } from "@/lib/models/Attendance";
import { AttendanceEvent } from "@/lib/models/AttendanceEvents";
import { AttendanceSession, AttendanceScanLog } from "@/lib/models/AttendanceSession";
import { Campus } from "@/lib/models/Academic";
import { User } from "@/lib/models/User";
import { SecurityEvent } from "@/lib/models/AuditLog";
import type { SessionUser } from "@/lib/auth/session";
import { generateChallenge, hashToken, parseSessionQrPayload, safeEqualHex, signSessionQr } from "@/lib/auth/tokens";
import { dayStartInTz } from "@/lib/attendance";
import { getPolicy } from "@/lib/attendance-server";
import { attendanceSnapshot } from "@/lib/attendance-service";
import { computeWorkedMinutes, evaluateCheckInStatus } from "@/lib/attendance-rules";
import { audit, newCorrelationId } from "@/lib/audit";
import { notifyUser } from "@/lib/notify";
import {
  confirmationReference,
  personalQrState,
  profileOf,
  resolveAssignment,
  todayOf,
  PersonalQrError,
} from "@/lib/personal-qr";

/**
 * HR-display QR attendance.
 *
 * HR creates an attendance session and displays its dynamic, rotating QR.
 * Student / Mentor / Staff scan it from their own dashboards; identity comes
 * from their secure session, never from the browser. The backend validates
 * the session token + eligibility and automatically records check-in or
 * check-out. Tokens rotate every ~30s and only their hash is stored, so a
 * screenshot of an expired QR cannot be reused.
 */

export const SESSION_TOKEN_TTL_SECONDS = 45;
export const SESSION_ROTATE_AFTER_SECONDS = 30;
export const SCANNER_ROLES = ["student", "mentor", "staff"] as const;

export class AttendanceSessionError extends PersonalQrError {}

function assertHr(session: SessionUser) {
  if (session.role !== "hr") {
    throw new AttendanceSessionError("Only HR can manage attendance sessions.", 403, "HR_ONLY_SESSION");
  }
}

export interface SessionConfig {
  campusId?: string;
  eligibleRoles?: string[];
  eligibleBootcampIds?: string[];
  eligibleBatchIds?: string[];
  startsAt?: string;
  endsAt?: string;
  mode?: string;
}

/** Pure session-scope decision, exported for tests. Returns error or null. */
export function sessionScopeError(
  session: {
    status: string;
    eligibleRoles?: string[];
    eligibleBootcampIds?: unknown[];
    eligibleBatchIds?: unknown[];
    campusId?: unknown;
    startsAt?: Date | string | null;
    endsAt?: Date | string | null;
  },
  user: { role: string; campusId?: unknown; bootcampId?: unknown; batchId?: unknown },
  now: Date
): string | null {
  if (session.status === "paused") return "This attendance session is paused by HR. Please wait for HR to resume it.";
  if (session.status !== "active") return "This attendance session has ended. Ask HR to start a new session.";
  if (session.startsAt && new Date(session.startsAt).getTime() > now.getTime())
    return "This attendance session has not started yet.";
  if (session.endsAt && new Date(session.endsAt).getTime() <= now.getTime())
    return "This attendance session time window has ended.";
  const roles = session.eligibleRoles?.length ? session.eligibleRoles : [...SCANNER_ROLES];
  if (!roles.includes(user.role)) return "Your role is not eligible for this attendance session.";
  const id = (v: unknown) => (v ? String(v) : null);
  if (session.campusId && id(user.campusId) && id(session.campusId) !== id(user.campusId))
    return "This QR is for a different campus.";
  const bootcamps = (session.eligibleBootcampIds || []).map(id);
  if (bootcamps.length && !bootcamps.includes(id(user.bootcampId)))
    return "Your bootcamp is not eligible for this attendance session.";
  const batches = (session.eligibleBatchIds || []).map(id);
  if (batches.length && !batches.includes(id(user.batchId)))
    return "Your batch is not eligible for this attendance session.";
  return null;
}

async function rotateToken(session: any, now: Date, force = false): Promise<string> {
  const token = generateChallenge();
  const expiresAt = new Date(now.getTime() + SESSION_TOKEN_TTL_SECONDS * 1000);
  const updated = await AttendanceSession.findOneAndUpdate(
    force
      ? { _id: session._id, status: { $in: ["active", "paused"] } }
      : { _id: session._id, status: "active", tokenExpiresAt: { $lte: new Date(now.getTime() + 15_000) } },
    { $set: { tokenHash: hashToken(token), tokenExpiresAt: expiresAt }, $inc: { tokenVersion: 1 } },
    { returnDocument: "after" }
  );
  if (!updated) return ""; // another request rotated first; caller refetches
  session.tokenHash = updated.tokenHash;
  session.tokenExpiresAt = updated.tokenExpiresAt;
  session.tokenVersion = updated.tokenVersion;
  return signSessionQr(session.publicId, token);
}

async function serializeSession(session: any, payload: string | null, now: Date) {
  const campus = session.campusId ? await Campus.findById(session.campusId).select("name").lean().catch(() => null) : null;
  return {
    id: String(session._id),
    publicId: session.publicId,
    status: session.status,
    campus: campus ? { id: String((campus as any)._id), name: (campus as any).name } : null,
    date: new Date(session.date).toISOString(),
    eligibleRoles: session.eligibleRoles,
    eligibleBootcampIds: (session.eligibleBootcampIds || []).map(String),
    eligibleBatchIds: (session.eligibleBatchIds || []).map(String),
    startsAt: session.startsAt ? new Date(session.startsAt).toISOString() : null,
    endsAt: session.endsAt ? new Date(session.endsAt).toISOString() : null,
    mode: session.mode,
    payload,
    tokenExpiresAt: new Date(session.tokenExpiresAt).toISOString(),
    serverNow: now.toISOString(),
  };
}

export async function createAttendanceSession(hr: SessionUser, config: SessionConfig, opts?: { ip?: string; now?: Date }) {
  assertHr(hr);
  await connectDB();
  const now = opts?.now ?? new Date();
  const { policy } = await getPolicy();
  const roles = (config.eligibleRoles?.length ? config.eligibleRoles : [...SCANNER_ROLES]).filter((r) =>
    (SCANNER_ROLES as readonly string[]).includes(r)
  );
  if (!roles.length) throw new AttendanceSessionError("Select at least one eligible role.", 400, "NO_ROLES");
  if (config.campusId && !(await Campus.findById(config.campusId).catch(() => null)))
    throw new AttendanceSessionError("Selected campus was not found.", 400, "CAMPUS_NOT_FOUND");

  // One live session per HR: end previous active/paused sessions.
  await AttendanceSession.updateMany(
    { createdBy: hr.id, status: { $in: ["active", "paused"] } },
    { $set: { status: "ended", endedAt: now } }
  );
  const token = generateChallenge();
  const session = await AttendanceSession.create({
    publicId: crypto.randomBytes(9).toString("base64url"),
    createdBy: hr.id,
    campusId: config.campusId || undefined,
    date: dayStartInTz(now, policy.timezone),
    status: "active",
    eligibleRoles: roles,
    eligibleBootcampIds: config.eligibleBootcampIds || [],
    eligibleBatchIds: config.eligibleBatchIds || [],
    startsAt: config.startsAt ? new Date(config.startsAt) : undefined,
    endsAt: config.endsAt ? new Date(config.endsAt) : undefined,
    mode: (config.mode || "daily").slice(0, 40),
    tokenHash: hashToken(token),
    tokenExpiresAt: new Date(now.getTime() + SESSION_TOKEN_TTL_SECONDS * 1000),
    tokenVersion: 1,
  });
  await audit(hr, "attendance_session.created", "AttendanceSession", session.publicId, { campusId: config.campusId ?? null, roles }, opts?.ip, {
    sourceModule: "qr",
  });
  return serializeSession(session, signSessionQr(session.publicId, token), now);
}

async function currentSession(hr: SessionUser) {
  return AttendanceSession.findOne({ createdBy: hr.id, status: { $in: ["active", "paused"] } }).sort({ createdAt: -1 });
}

/** HR display data: current session with a fresh payload + live monitoring. */
export async function hrSessionDisplay(hr: SessionUser, opts?: { now?: Date }) {
  assertHr(hr);
  await connectDB();
  const now = opts?.now ?? new Date();
  let session = await currentSession(hr);
  let payload: string | null = null;
  if (session && session.status === "active") {
    if (new Date(session.tokenExpiresAt).getTime() - now.getTime() <= 15_000) {
      payload = await rotateToken(session, now);
      if (!payload) {
        session = await currentSession(hr);
        if (session) payload = await rotateToken(session, now, true);
      }
    } else {
      // Token still valid but raw token is never stored; rotate so HR always
      // receives a displayable payload. Rotation invalidates screenshots.
      payload = await rotateToken(session, now, true);
    }
  }
  const { policy } = await getPolicy();
  const date = dayStartInTz(now, policy.timezone);
  const [recent, checkIns, checkOuts, rejected, late, activeSessions] = await Promise.all([
    AttendanceScanLog.find({ at: { $gte: date } }).sort({ at: -1 }).limit(25).populate("userId", "name role profile").lean(),
    Attendance.countDocuments({ date, checkInAt: { $exists: true, $ne: null } }),
    Attendance.countDocuments({ date, checkOutAt: { $exists: true, $ne: null } }),
    AttendanceScanLog.countDocuments({ at: { $gte: date }, action: "rejected" }),
    Attendance.countDocuments({ date, status: "late" }),
    AttendanceSession.countDocuments({ status: "active", date }),
  ]);
  const missingCheckouts = await Attendance.countDocuments({
    date,
    checkInAt: { $exists: true, $ne: null },
    $or: [{ checkOutAt: { $exists: false } }, { checkOutAt: null }],
  });
  return {
    session: session ? await serializeSession(session, payload, now) : null,
    serverNow: now.toISOString(),
    live: {
      checkIns,
      checkOuts,
      rejected,
      late,
      missingCheckouts,
      activeSessions,
      recent: recent.map((r: any) => ({
        id: String(r._id),
        name: r.userId?.name ?? "User",
        role: r.userId?.role ?? null,
        avatarUrl: r.userId?.profile?.avatarUrl ?? null,
        action: r.action,
        status: r.status ?? null,
        reason: r.reason ?? null,
        confirmationRef: r.confirmationRef ?? null,
        at: new Date(r.at).toISOString(),
      })),
    },
  };
}

export async function controlAttendanceSession(
  hr: SessionUser,
  action: "pause" | "resume" | "end" | "regenerate",
  opts?: { ip?: string; now?: Date }
) {
  assertHr(hr);
  await connectDB();
  const now = opts?.now ?? new Date();
  const session = await currentSession(hr);
  if (!session) throw new AttendanceSessionError("No active attendance session found. Start a session first.", 404, "NO_SESSION");
  if (action === "pause") {
    session.status = "paused";
    session.pausedAt = now;
    await session.save();
  } else if (action === "resume") {
    session.status = "active";
    await session.save();
    const payload = await rotateToken(session, now, true);
    await audit(hr, "attendance_session.resumed", "AttendanceSession", session.publicId, {}, opts?.ip, { sourceModule: "qr" });
    return serializeSession(session, payload, now);
  } else if (action === "end") {
    session.status = "ended";
    session.endedAt = now;
    await session.save();
    await audit(hr, "attendance_session.ended", "AttendanceSession", session.publicId, {}, opts?.ip, { sourceModule: "qr" });
    return { ...await serializeSession(session, null, now), payload: null };
  } else {
    if (session.status !== "active") throw new AttendanceSessionError("Resume the session before regenerating the QR.", 409, "SESSION_PAUSED");
    const payload = await rotateToken(session, now, true);
    await audit(hr, "attendance_session.regenerated", "AttendanceSession", session.publicId, {}, opts?.ip, { sourceModule: "qr" });
    return serializeSession(session, payload, now);
  }
  await audit(hr, `attendance_session.${action}d`, "AttendanceSession", session.publicId, {}, opts?.ip, { sourceModule: "qr" });
  return serializeSession(session, null, now);
}

/** Personal attendance page data for Student/Mentor/Staff (no personal QR). */
export async function myAttendanceData(session: SessionUser, opts?: { now?: Date }) {
  await connectDB();
  const now = opts?.now ?? new Date();
  const user = await User.findById(session.id).catch(() => null);
  if (!user) throw new AttendanceSessionError("User account not found.", 404, "USER_NOT_FOUND");
  const assignment = await resolveAssignment(user);
  const { policy } = await getPolicy();
  const date = dayStartInTz(now, policy.timezone);
  const existing = await Attendance.findOne({ studentId: user._id, date });
  const historyDocs = await Attendance.find({ studentId: user._id }).sort({ date: -1 }).limit(15).lean();
  const [y, m] = new Date(now.toLocaleString("en-US", { timeZone: policy.timezone })).toISOString().slice(0, 7).split("-").map(Number);
  const monthDocs = await Attendance.find({
    studentId: user._id,
    date: { $gte: new Date(Date.UTC(y, m - 1, 1)), $lt: new Date(Date.UTC(y, m, 1)) },
  }).select("status").lean();
  const attended = monthDocs.filter((r: any) => ["present", "late"].includes(r.status)).length;
  return {
    profile: profileOf(user, assignment),
    eligibility: { eligible: !assignment.error, error: assignment.error },
    today: { ...todayOf(existing, now, policy), timezone: policy.timezone },
    history: historyDocs.map((r: any) => ({
      id: String(r._id),
      date: new Date(r.date).toISOString().slice(0, 10),
      status: r.status,
      checkInAt: r.checkInAt ? new Date(r.checkInAt).toISOString() : null,
      checkOutAt: r.checkOutAt ? new Date(r.checkOutAt).toISOString() : null,
      workedMinutes: r.workedMinutes ?? null,
      method: r.method ?? null,
    })),
    monthly: {
      present: monthDocs.filter((r: any) => r.status === "present").length,
      late: monthDocs.filter((r: any) => r.status === "late").length,
      absent: monthDocs.filter((r: any) => r.status === "absent").length,
      total: monthDocs.length,
      percentage: monthDocs.length ? Math.round((attended / monthDocs.length) * 100) : 0,
    },
  };
}

async function logRejected(userId: string, requestId: string, reason: string, now: Date, sessionId?: any, ip?: string) {
  await AttendanceScanLog.create({ requestId, userId, sessionId, action: "rejected", reason, at: now }).catch(() => {});
  await SecurityEvent.create({ type: "qr_scan_failed", userId, ip, metadata: { reason } }).catch(() => {});
}

/**
 * Student/Mentor/Staff scans the HR-displayed QR. Identity is the secure
 * session user. Backend decides check-in vs check-out atomically.
 */
export async function scanAttendanceSession(
  sessionUser: SessionUser,
  payload: string,
  requestId: string,
  opts?: { ip?: string; now?: Date }
) {
  if (!(SCANNER_ROLES as readonly string[]).includes(sessionUser.role)) {
    throw new AttendanceSessionError("Only students, mentors and staff can scan the HR attendance QR.", 403, "SCANNER_ROLE_ONLY");
  }
  await connectDB();
  const now = opts?.now ?? new Date();
  const correlationId = newCorrelationId();

  // Idempotent retry: same request id + same user returns the original result.
  const prior = await AttendanceScanLog.findOne({ requestId, userId: sessionUser.id });
  if (prior && prior.action !== "rejected") {
    const att = prior.attendanceId ? await Attendance.findById(prior.attendanceId) : null;
    return {
      action: prior.action,
      status: prior.status ?? att?.status ?? null,
      checkInAt: att?.checkInAt ? new Date(att.checkInAt).toISOString() : null,
      checkOutAt: att?.checkOutAt ? new Date(att.checkOutAt).toISOString() : null,
      workedMinutes: att?.workedMinutes ?? null,
      at: new Date(prior.at).toISOString(),
      confirmationRef: prior.confirmationRef ?? null,
      duplicate: true,
      message: "This scan was already recorded. No duplicate attendance was created.",
    };
  }

  const fail = async (message: string, status: number, code: string, sessionId?: any): Promise<never> => {
    await logRejected(sessionUser.id, requestId, message, now, sessionId, opts?.ip);
    throw new AttendanceSessionError(message, status, code);
  };

  const parsed = parseSessionQrPayload(payload);
  if (!parsed) return fail("Invalid or modified QR code. Scan the QR shown by HR.", 400, "INVALID_QR");
  const session = await AttendanceSession.findOne({ publicId: parsed.publicId });
  if (!session) return fail("Invalid attendance QR. Scan the QR shown by HR.", 400, "INVALID_QR");
  if (!safeEqualHex(hashToken(parsed.token), session.tokenHash))
    return fail("This QR code has expired or was replaced. Scan the current QR shown by HR.", 410, "QR_EXPIRED", session._id);
  if (new Date(session.tokenExpiresAt).getTime() <= now.getTime())
    return fail("This QR code has expired. Scan the current QR shown by HR.", 410, "QR_EXPIRED", session._id);

  const user = await User.findById(sessionUser.id).catch(() => null);
  if (!user) return fail("User account not found.", 404, "USER_NOT_FOUND", session._id);
  const assignment = await resolveAssignment(user, { actor: sessionUser, ip: opts?.ip });
  if (assignment.error) return fail(assignment.error, 403, "NOT_ELIGIBLE", session._id);

  const scopeError = sessionScopeError(
    session,
    {
      role: user.role,
      campusId: assignment.campus?._id || user.campusId,
      bootcampId: assignment.bootcamp?._id || user.bootcampId,
      batchId: assignment.batchId,
    },
    now
  );
  if (scopeError) return fail(scopeError, 403, "SESSION_SCOPE", session._id);

  const { policy } = await getPolicy();
  const date = dayStartInTz(now, policy.timezone);
  const existing = await Attendance.findOne({ studentId: user._id, date });
  const state = personalQrState(existing, now, policy.minWorkedMinutes, policy.timezone);
  if (state.checkoutTooEarly) return fail(state.message, 409, "CHECKOUT_TOO_EARLY", session._id);

  const reference = confirmationReference(String(existing?._id || session._id), now);
  const action = state.action;
  let item: any = existing;
  let status: string | null = existing?.status ?? null;

  if (action === "check_in") {
    status = evaluateCheckInStatus(now, policy) as typeof status;
    const fields = {
      status: status as "present" | "late",
      checkInAt: now,
      method: "qr" as const,
      markedBy: session.createdBy,
      sessionId: session._id,
      scannerStation: "HR QR Session",
      confirmationRef: reference,
      policySnapshot: { timezone: policy.timezone, shiftStart: policy.shiftStart, shiftEnd: policy.shiftEnd, minWorkedMinutes: policy.minWorkedMinutes },
      checkInGeo: { verified: true, method: "hr_session_qr", issuedBy: String(session.createdBy), at: now },
      ...(assignment.batchId ? { batchId: assignment.batchId } : {}),
      ...(assignment.bootcamp ? { bootcampId: assignment.bootcamp._id } : {}),
      ...(assignment.campus ? { campusId: assignment.campus._id } : {}),
    };
    if (existing) {
      item = await Attendance.findOneAndUpdate(
        { _id: existing!._id, $or: [{ checkInAt: { $exists: false } }, { checkInAt: null }] },
        { $set: fields },
        { returnDocument: "after" }
      );
      if (!item) return fail("You already checked in a moment ago.", 409, "ALREADY_CHECKED_IN", session._id);
    } else {
      try {
        item = await Attendance.create({ studentId: user._id, date, ...fields });
      } catch (e: any) {
        if (e?.code === 11000) return fail("You already checked in a moment ago.", 409, "ALREADY_CHECKED_IN", session._id);
        throw e;
      }
    }
  } else if (action === "check_out") {
    const workedMinutes = computeWorkedMinutes(existing!.checkInAt!, now);
    item = await Attendance.findOneAndUpdate(
      {
        _id: existing!._id,
        checkInAt: { $exists: true, $ne: null, $lte: now },
        $or: [{ checkOutAt: { $exists: false } }, { checkOutAt: null }],
      },
      {
        $set: {
          checkOutAt: now,
          workedMinutes,
          method: "qr",
          markedBy: session.createdBy,
          sessionId: session._id,
          scannerStation: "HR QR Session",
          confirmationRef: reference,
          checkOutGeo: { verified: true, method: "hr_session_qr", issuedBy: String(session.createdBy), at: now },
        },
      },
      { returnDocument: "after" }
    );
    if (!item) return fail("You already checked out a moment ago.", 409, "ALREADY_CHECKED_OUT", session._id);
    status = item.status;
  }

  await AttendanceScanLog.create({
    requestId,
    userId: user._id,
    sessionId: session._id,
    action,
    attendanceId: item?._id,
    status: status ?? undefined,
    confirmationRef: reference,
    at: now,
  }).catch(() => {});
  if (action !== "complete") {
    await AttendanceEvent.create({
      userId: user._id,
      attendanceId: item._id,
      batchId: item.batchId,
      date,
      type: "qr_scan",
      source: "qr",
      previous: attendanceSnapshot(existing),
      next: attendanceSnapshot(item),
      actorId: user._id,
      correlationId,
    }).catch(() => {});
    await audit(sessionUser, "attendance_session.scan_success", "User", String(user._id), { action, status, session: session.publicId, confirmationRef: reference }, opts?.ip, {
      correlationId,
      sourceModule: "qr",
    }).catch(() => {});
    const timeLabel = now.toLocaleTimeString("en-GB", { timeZone: policy.timezone, hour: "2-digit", minute: "2-digit" });
    await notifyUser(String(user._id), {
      title: action === "check_in" ? "Attendance marked: checked in" : "Attendance marked: checked out",
      body: action === "check_in" ? `You checked in at ${timeLabel}${status === "late" ? " (late)" : ""}.` : `You checked out at ${timeLabel}.`,
      type: "attendance",
      link: `/${user.role}/attendance`,
      email: false,
    }).catch(() => {});
  }

  return {
    user: profileOf(user, assignment),
    action,
    status,
    checkInAt: item?.checkInAt ? new Date(item.checkInAt).toISOString() : null,
    checkOutAt: item?.checkOutAt ? new Date(item.checkOutAt).toISOString() : null,
    workedMinutes: item?.workedMinutes ?? null,
    at: now.toISOString(),
    campus: assignment.campus ? { id: String(assignment.campus._id), name: assignment.campus.name } : null,
    confirmationRef: reference,
    message:
      action === "complete"
        ? "Today's attendance is complete."
        : action === "check_in"
          ? `Checked in${status === "late" ? " (late)" : ""}.`
          : "Checked out.",
  };
}
