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
import { dayStartInTz, formatHHMM, minutesOfDayInTz, parseHHMM } from "@/lib/attendance";
import { AttendanceCorrection } from "@/lib/models/AttendancePolicy";
import { getPolicy } from "@/lib/attendance-server";
import { attendanceSnapshot } from "@/lib/attendance-service";
import { checkoutEligibleAt, computeWorkedMinutes, isOvernightShift } from "@/lib/attendance-rules";
import { AttendancePolicyDoc } from "@/lib/models/AttendanceEnterprise";
import { Notification } from "@/lib/models/Communication";
import {
  attendanceDateKeyForInstant,
  classifyAttendance,
  nextAction,
  policySnapshotOf,
  resolvePolicy,
  type PolicyResolution,
} from "@/lib/attendance-policy-engine";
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


export type CurrentAttendanceState = "NOT_STARTED" | "CHECKED_IN" | "COMPLETED" | "MISSING_CHECKOUT";

/**
 * Pure personal-dashboard state. A past-day check-in without check-out is
 * reported separately as a warning; it only becomes the current state when
 * today has not started, so it never hides a live check-in.
 */
export function deriveCurrentState(
  today: { checkInAt?: Date | string | null; checkOutAt?: Date | string | null } | null | undefined,
  hasMissingCheckout = false
): CurrentAttendanceState {
  if (today?.checkInAt && today?.checkOutAt) return "COMPLETED";
  if (today?.checkInAt) return "CHECKED_IN";
  if (hasMissingCheckout) return "MISSING_CHECKOUT";
  return "NOT_STARTED";
}

/** Minutes checked in after shift start + grace (0 when on time / overnight tail). */
export function lateMinutesFor(
  checkInAt: Date | string | null | undefined,
  policy: { timezone: string; shiftStart: string; shiftEnd: string; graceMinutes: number }
): number {
  if (!checkInAt) return 0;
  const mins = minutesOfDayInTz(new Date(checkInAt), policy.timezone);
  const start = parseHHMM(policy.shiftStart);
  const end = parseHHMM(policy.shiftEnd);
  if (isOvernightShift(policy) && mins <= end) return 0; // after-midnight part of the shift
  return Math.max(0, mins - (start + (policy.graceMinutes ?? 0)));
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
  const [y, m] = new Date(now.toLocaleString("en-US", { timeZone: policy.timezone })).toISOString().slice(0, 7).split("-").map(Number);
  const [historyDocs, monthDocs, missingDoc, latestCorrection, lastScanDoc] = await Promise.all([
    Attendance.find({ studentId: user._id }).sort({ date: -1 }).limit(15).lean(),
    Attendance.find({
      studentId: user._id,
      date: { $gte: new Date(Date.UTC(y, m - 1, 1)), $lt: new Date(Date.UTC(y, m, 1)) },
    }).select("status").lean(),
    // Most recent past day with a check-in but no check-out.
    Attendance.findOne({
      studentId: user._id,
      date: { $lt: date },
      checkInAt: { $exists: true, $ne: null },
      $or: [{ checkOutAt: { $exists: false } }, { checkOutAt: null }],
    }).sort({ date: -1 }).lean().catch(() => null),
    AttendanceCorrection.findOne({ userId: user._id }).sort({ createdAt: -1 }).lean().catch(() => null),
    AttendanceScanLog.findOne({ userId: user._id, action: { $ne: "rejected" } }).sort({ at: -1 }).lean().catch(() => null),
  ]);
  const attended = monthDocs.filter((r: any) => ["present", "late"].includes(r.status)).length;
  const monthlyPercentage = monthDocs.length ? Math.round((attended / monthDocs.length) * 100) : 0;
  const missingCheckoutWarning = missingDoc
    ? {
        date: new Date((missingDoc as any).date).toISOString().slice(0, 10),
        checkInAt: (missingDoc as any).checkInAt ? new Date((missingDoc as any).checkInAt).toISOString() : null,
        message: "You checked in on a previous day but did not check out. Please ask HR to correct it.",
      }
    : null;
  const currentState = deriveCurrentState(existing, !!missingCheckoutWarning);
  const lateMinutes = lateMinutesFor(existing?.checkInAt, policy);
  const campusName = assignment.campus?.name ?? policy.campus?.name ?? null;
  const policySummary = {
    shiftStart: policy.shiftStart,
    shiftEnd: policy.shiftEnd,
    graceMinutes: policy.graceMinutes,
    minWorkedMinutes: policy.minWorkedMinutes,
    timezone: policy.timezone,
  };
  const eligibleAt = existing?.checkInAt && !existing?.checkOutAt
    ? checkoutEligibleAt(existing.checkInAt, policy.minWorkedMinutes)
    : null;
  return {
    profile: profileOf(user, assignment),
    eligibility: { eligible: !assignment.error, error: assignment.error },
    // Additive personal-dashboard fields (existing fields unchanged).
    scheduledShift: {
      ...policySummary,
      label: `${formatHHMM(policy.shiftStart)} – ${formatHHMM(policy.shiftEnd)}`,
    },
    currentState,
    lateMinutes,
    campusName,
    campus: assignment.campus
      ? { id: String(assignment.campus._id), name: assignment.campus.name }
      : policy.campus
        ? { id: policy.campus._id ?? null, name: policy.campus.name }
        : null,
    policy: policySummary,
    monthlyPercentage,
    missingCheckoutWarning,
    correctionStatus: latestCorrection
      ? {
          status: (latestCorrection as any).status,
          kind: (latestCorrection as any).kind,
          date: new Date((latestCorrection as any).date).toISOString().slice(0, 10),
          createdAt: (latestCorrection as any).createdAt ? new Date((latestCorrection as any).createdAt).toISOString() : null,
          reviewedAt: (latestCorrection as any).reviewedAt ? new Date((latestCorrection as any).reviewedAt).toISOString() : null,
          reviewNote: (latestCorrection as any).reviewNote ?? null,
        }
      : null,
    lastScan: lastScanDoc
      ? {
          action: (lastScanDoc as any).action,
          status: (lastScanDoc as any).status ?? null,
          at: new Date((lastScanDoc as any).at).toISOString(),
          confirmationRef: (lastScanDoc as any).confirmationRef ?? null,
        }
      : null,
    today: {
      ...todayOf(existing, now, policy),
      timezone: policy.timezone,
      currentState,
      lateMinutes,
      checkoutEligibleAt: eligibleAt ? eligibleAt.toISOString() : null,
      checkoutAvailable: eligibleAt ? now.getTime() >= eligibleAt.getTime() : false,
    },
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
      percentage: monthlyPercentage,
    },
  };
}


/**
 * Best-effort HR notification for attendance events (check-in / check-out /
 * late / rejected scan). In-app only (no email), name + role + time only —
 * never tokens, geo or other private data. Identical rejected-scan notices
 * are de-duplicated for 10 minutes so a stuck scanner cannot spam HR.
 */
async function notifyHrAttendance(type: string, title: string, body: string, now: Date) {
  try {
    if (type === "attendance_rejected") {
      const recent = await Notification.findOne({
        type,
        body,
        createdAt: { $gte: new Date(now.getTime() - 10 * 60_000) },
      }).select("_id").lean();
      if (recent) return;
    }
    const hrs = await User.find({ role: "hr", status: "active", deletedAt: { $exists: false } })
      .select("_id")
      .lean();
    if (!hrs.length) return;
    await Notification.insertMany(
      hrs.map((h: any) => ({ userId: h._id, title, body, type, link: "/hr/attendance", read: false }))
    );
  } catch {
    // Notifications must never break a scan.
  }
}

/**
 * Resolve the enterprise policy for this scanner: org default from the
 * AttendanceSettings singleton, overridden field-by-field by scoped
 * AttendancePolicyDoc documents (user > role > batch > bootcamp > campus > org).
 */
async function resolveScanPolicy(
  user: any,
  assignment: { batchId?: any; bootcamp?: any; campus?: any },
  orgPolicy: { timezone: string; shiftStart: string; shiftEnd: string; graceMinutes: number; minWorkedMinutes: number }
): Promise<PolicyResolution> {
  const ctx = {
    userId: String(user._id),
    role: user.role as string,
    batchId: assignment.batchId ? String(assignment.batchId) : null,
    bootcampId: assignment.bootcamp ? String(assignment.bootcamp._id) : user.bootcampId ? String(user.bootcampId) : null,
    campusId: assignment.campus ? String(assignment.campus._id) : user.campusId ? String(user.campusId) : null,
  };
  const scopeOr: Record<string, unknown>[] = [{ scopeType: "org" }, { scopeType: "role", scopeId: ctx.role }, { scopeType: "user", scopeId: ctx.userId }];
  if (ctx.batchId) scopeOr.push({ scopeType: "batch", scopeId: ctx.batchId });
  if (ctx.bootcampId) scopeOr.push({ scopeType: "bootcamp", scopeId: ctx.bootcampId });
  if (ctx.campusId) scopeOr.push({ scopeType: "campus", scopeId: ctx.campusId });
  const docs = await AttendancePolicyDoc.find({ active: true, $or: scopeOr }).lean().catch(() => []);
  return resolvePolicy(docs as any, ctx, {
    timezone: orgPolicy.timezone,
    shiftStart: orgPolicy.shiftStart,
    shiftEnd: orgPolicy.shiftEnd,
    graceMinutes: orgPolicy.graceMinutes,
    minDurationMinutes: orgPolicy.minWorkedMinutes,
  });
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

  const fail = async (
    message: string,
    status: number,
    code: string,
    sessionId?: any,
    data?: Record<string, unknown>
  ): Promise<never> => {
    await logRejected(sessionUser.id, requestId, message, now, sessionId, opts?.ip);
    await notifyHrAttendance(
      "attendance_rejected",
      "Attendance scan rejected",
      `${sessionUser.name} (${sessionUser.role}): ${message}`,
      now
    );
    throw new AttendanceSessionError(message, status, code, data);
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
  const resolution = await resolveScanPolicy(user, assignment, policy);
  const resolved = resolution.policy;
  // Overnight shifts: after-midnight scans belong to the shift-start date.
  const dateKey = attendanceDateKeyForInstant(now, resolved);
  const date = new Date(`${dateKey}T00:00:00.000Z`);
  const existing = await Attendance.findOne({ studentId: user._id, date });
  const state = personalQrState(existing, now, resolved.minDurationMinutes, resolved.timezone);
  if (state.action === "check_out") {
    const gate = nextAction(existing, resolved, now, dateKey);
    if (!gate.checkoutAvailable) {
      const availableAt = gate.checkoutAvailableAt;
      const timeLabel = availableAt
        ? availableAt.toLocaleTimeString("en-GB", { timeZone: resolved.timezone, hour: "2-digit", minute: "2-digit", hour12: true })
        : null;
      return fail(
        timeLabel ? `Checkout is not available yet. It becomes available at ${timeLabel}.` : gate.message,
        409,
        "CHECKOUT_NOT_YET_AVAILABLE",
        session._id,
        { checkoutAvailableAt: availableAt ? availableAt.toISOString() : null }
      );
    }
  }

  const reference = confirmationReference(String(existing?._id || session._id), now);
  const action = state.action;
  let item: any = existing;
  let status: string | null = existing?.status ?? null;

  let classification: ReturnType<typeof classifyAttendance> | null = null;
  if (action === "check_in") {
    classification = classifyAttendance({ dateKey, checkInAt: now }, resolved, now);
    status = (classification.isLate ? "late" : "present") as typeof status;
    const fields = {
      status: status as "present" | "late",
      checkInAt: now,
      method: "qr" as const,
      markedBy: session.createdBy,
      sessionId: session._id,
      scannerStation: "HR QR Session",
      confirmationRef: reference,
      policySnapshot: policySnapshotOf(resolution, classification),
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
    classification = classifyAttendance(
      { dateKey, checkInAt: existing!.checkInAt, checkOutAt: now, status: existing!.status },
      resolved,
      now
    );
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
          policySnapshot: policySnapshotOf(resolution, classification),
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
    const timeLabel = now.toLocaleTimeString("en-GB", { timeZone: resolved.timezone, hour: "2-digit", minute: "2-digit" });
    await notifyHrAttendance(
      action === "check_in" ? (status === "late" ? "attendance_late" : "attendance_check_in") : "attendance_check_out",
      action === "check_in" ? (status === "late" ? "Late check-in" : "Check-in") : "Check-out",
      `${user.name} (${user.role}) ${action === "check_in" ? "checked in" : "checked out"} at ${timeLabel}${
        action === "check_in" && classification && classification.lateMinutes > 0
          ? ` (${classification.lateMinutes} min late)`
          : ""
      }.`,
      now
    );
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
    classification: classification?.classification ?? null,
    lateMinutes: classification?.lateMinutes ?? null,
    confirmationRef: reference,
    message:
      action === "complete"
        ? "Today's attendance is complete."
        : action === "check_in"
          ? `Checked in${status === "late" ? " (late)" : ""}.`
          : "Checked out.",
  };
}
