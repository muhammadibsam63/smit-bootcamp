import { connectDB } from "@/lib/db";
import { Attendance } from "@/lib/models/Attendance";
import { AttendanceEvent, QRChallenge } from "@/lib/models/AttendanceEvents";
import { Batch, Bootcamp, Campus, Enrollment } from "@/lib/models/Academic";
import { ensureStudentEnrollment } from "@/lib/enrollment-repair";
import { User } from "@/lib/models/User";
import { SecurityEvent } from "@/lib/models/AuditLog";
import type { SessionUser } from "@/lib/auth/session";
import { generateChallenge, parseQrPayload, signQrChallenge } from "@/lib/auth/tokens";
import { dayStartInTz, formatHHMM, tzDateKey } from "@/lib/attendance";
import { getPolicy, type Policy } from "@/lib/attendance-server";
import { attendanceSnapshot } from "@/lib/attendance-service";
import {
  canCheckOut,
  checkoutState,
  computeWorkedMinutes,
  evaluateCheckInStatus,
  nextQrAction,
  type AttendanceSnapshot,
} from "@/lib/attendance-rules";
import { audit, newCorrelationId } from "@/lib/audit";
import { notifyUser } from "@/lib/notify";

/**
 * Reverse personal-QR attendance.
 *
 * Student / Staff / Mentor display a short-lived personal QR; ONLY HR scans it.
 * A scan is an automatic transaction: the backend decides check-in vs
 * check-out from today's state, atomically consumes the one-time challenge
 * and records attendance with server time under the Karachi policy.
 */

export const PERSONAL_QR_TTL_SECONDS = 60;

export type PersonalQrRole = "student" | "staff" | "mentor";
export type QrAction = "check_in" | "check_out" | "complete";

export class PersonalQrError extends Error {
  status: number;
  code: string;
  data?: Record<string, unknown>;
  constructor(message: string, status = 400, code = "PERSONAL_QR_ERROR", data?: Record<string, unknown>) {
    super(message);
    this.name = "PersonalQrError";
    this.status = status;
    this.code = code;
    this.data = data;
  }
}

/** Stable public code derived from the account id, e.g. SMIT-1A2B3C. No personal data. */
export function userCode(id: string): string {
  const tail = String(id || "").replace(/[^a-zA-Z0-9]/g, "").slice(-6).toUpperCase().padStart(6, "0");
  return `SMIT-${tail}`;
}

/* ------------------------------------------------------------------ */
/* Eligibility (pure)                                                  */
/* ------------------------------------------------------------------ */

export interface EligibilityFacts {
  accountStatus?: string | null;
  deletedAt?: Date | string | null;
  /** Student: an Enrollment with status "active" exists. */
  hasActiveEnrollment?: boolean;
  /** Student: status of the enrolled batch ("active" required); null = batch missing. */
  batchStatus?: string | null;
  /** Student: the batch's bootcamp record exists. */
  hasBootcamp?: boolean;
  /** Staff assignment signals. */
  department?: string | null;
  designation?: string | null;
  hasBatchId?: boolean;
  /** Mentor: listed in some Batch.mentorIds, or has a batchId assigned. */
  mentorAssigned?: boolean;
  /** Student: User.batchId is set (distinguishes "no batch" from "enrollment drift"). */
  hasAssignedBatch?: boolean;
  /** Student: status of the enrollment row for the assigned batch, if any. */
  enrollmentStatus?: string | null;
  /** Student: precise blocked reason from enrollment repair, when self-heal could not fix it. */
  repairBlockedReason?: string | null;
  /** Mentor: status of the assigned batch; archived/cancelled/completed cannot use QR. */
  assignmentBatchStatus?: string | null;
}

/**
 * Pure eligibility decision. Returns a precise, user-facing error message,
 * or null when the account may use a personal attendance QR.
 */
export function eligibilityError(role: string, facts: EligibilityFacts): string | null {
  if (facts.deletedAt || facts.accountStatus !== "active") {
    if (facts.accountStatus === "suspended") {
      return "Your account is suspended. Ask HR to reactivate your account.";
    }
    return "Your account is not active. Ask HR to reactivate your account.";
  }
  if (role === "hr") return "HR accounts do not have a personal attendance QR. HR scans other users' QR codes.";
  if (role === "student") {
    if (!facts.hasActiveEnrollment) {
      if (facts.repairBlockedReason) return facts.repairBlockedReason;
      if (facts.enrollmentStatus === "suspended") return "Your enrollment is suspended. Ask HR to reactivate your enrollment.";
      if (facts.enrollmentStatus === "completed") return "Your enrollment is completed. Ask HR to assign you to a new batch.";
      if (!facts.hasAssignedBatch) return "No batch is assigned to you yet. Ask HR to assign you to a batch.";
      return "No active enrollment found. Ask HR to assign you to a batch.";
    }
    if (facts.batchStatus === "planned") return "Your batch has not started yet. Ask HR when your batch will become active.";
    if (facts.batchStatus !== "active") return "Your batch is not active. Ask HR to check your batch assignment.";
    if (!facts.hasBootcamp) return "Your batch is not linked to a bootcamp. Ask HR to check your batch.";
    return null;
  }
  if (role === "staff") {
    if (!facts.department?.trim() && !facts.designation?.trim() && !facts.hasBatchId) {
      return "No staff assignment found. Ask HR to add your department.";
    }
    return null;
  }
  if (role === "mentor") {
    if (!facts.mentorAssigned && !facts.hasBatchId) {
      return "No mentor assignment found. Ask HR to assign you to a batch.";
    }
    if (["archived", "cancelled", "completed"].includes(facts.assignmentBatchStatus || "")) {
      return "Your assigned batch is not active. Ask HR to assign you to an active batch.";
    }
    return null;
  }
  return "This account cannot use a personal attendance QR.";
}

interface ResolvedAssignment {
  error: string | null;
  batch: any | null;
  bootcamp: any | null;
  campus: any | null;
  batchId: any | undefined;
}

/** Loads enrollment / batch / bootcamp facts for a user document and applies eligibilityError. */
async function resolveAssignment(
  user: any,
  opts?: { actor?: SessionUser | null; ip?: string }
): Promise<ResolvedAssignment> {
  const facts: EligibilityFacts = {
    accountStatus: user.status,
    deletedAt: user.deletedAt ?? null,
    department: user.profile?.department ?? null,
    designation: user.profile?.designation ?? null,
    hasBatchId: !!user.batchId,
  };
  let batch: any = null;
  let bootcamp: any = null;
  let campus: any = null;

  if (user.role === "student") {
    facts.hasAssignedBatch = !!user.batchId;
    // Self-heal enrollment drift (batch assigned but enrollment missing /
    // withdrawn) only when batch + bootcamp + campus are all valid and
    // active. Otherwise the plan gives the precise blocked reason.
    const repair = await ensureStudentEnrollment(user, {
      mode: "qr_self_heal",
      actor: opts?.actor ?? null,
      ip: opts?.ip,
    }).catch(() => null);
    if (repair?.plan.action === "blocked") facts.repairBlockedReason = repair.plan.reason;
    const enrollment = await Enrollment.findOne({ studentId: user._id, status: "active" }).sort({ createdAt: -1 });
    facts.hasActiveEnrollment = !!enrollment;
    if (!enrollment && user.batchId) {
      const own = await Enrollment.findOne({ studentId: user._id, batchId: user.batchId }).select("status").lean();
      facts.enrollmentStatus = (own as any)?.status ?? null;
    }
    if (enrollment) batch = await Batch.findById(enrollment.batchId);
    if (!batch && repair?.batch) batch = repair.batch;
    facts.batchStatus = batch ? batch.status : null;
    if (batch?.bootcampId) bootcamp = await Bootcamp.findById(batch.bootcampId);
    facts.hasBootcamp = !!bootcamp && bootcamp.status !== "archived";
    if (batch?.campusId) campus = await Campus.findById(batch.campusId).catch(() => null);
  } else if (user.role === "mentor") {
    batch = await Batch.findOne({ mentorIds: user._id }).sort({ status: 1, createdAt: -1 });
    facts.mentorAssigned = !!batch || !!user.batchId;
    if (!batch && user.batchId) batch = await Batch.findById(user.batchId);
    const bootcampId = batch?.bootcampId || user.bootcampId;
    if (bootcampId) bootcamp = await Bootcamp.findById(bootcampId);
  } else if (user.role === "staff") {
    if (user.batchId) batch = await Batch.findById(user.batchId);
    const bootcampId = batch?.bootcampId || user.bootcampId;
    if (bootcampId) bootcamp = await Bootcamp.findById(bootcampId);
  }

  if (user.role === "mentor") facts.assignmentBatchStatus = batch ? batch.status : null;
  if (!campus && batch?.campusId) campus = await Campus.findById(batch.campusId).catch(() => null);
  if (!campus && user.campusId) campus = await Campus.findById(user.campusId).catch(() => null);

  return {
    error: eligibilityError(user.role, facts),
    batch,
    bootcamp,
    campus,
    batchId: batch?._id || user.batchId || undefined,
  };
}

function serializeBatch(batch: any) {
  return batch ? { id: String(batch._id), name: batch.name, code: batch.code ?? null } : null;
}
function serializeBootcamp(bootcamp: any) {
  return bootcamp ? { id: String(bootcamp._id), name: bootcamp.name } : null;
}
function profileOf(user: any, assignment: ResolvedAssignment) {
  return {
    name: user.name,
    role: user.role,
    userCode: userCode(String(user._id)),
    avatarUrl: user.profile?.avatarUrl ?? null,
    department: user.profile?.department ?? user.profile?.designation ?? null,
    batch: serializeBatch(assignment.batch),
    bootcamp: serializeBootcamp(assignment.bootcamp),
    campus: assignment.campus ? { id: String(assignment.campus._id), name: assignment.campus.name } : null,
  };
}

/* ------------------------------------------------------------------ */
/* State machine (pure)                                                */
/* ------------------------------------------------------------------ */

export interface SerializedCheckoutState {
  eligible: boolean;
  eligibleAt: string | null;
  message: string;
  action: "none" | QrAction;
}

export function serializeCheckoutState(
  existing: AttendanceSnapshot | null | undefined,
  now: Date,
  minWorkedMinutes: number,
  timezone: string
): SerializedCheckoutState {
  const s = checkoutState(existing, now, minWorkedMinutes, timezone);
  return {
    eligible: s.eligible,
    eligibleAt: s.eligibleAt ? s.eligibleAt.toISOString() : null,
    message: s.message,
    action: s.action,
  };
}

/** Pure next-action decision for a personal QR, including check-out-too-early. */
export function personalQrState(
  existing: AttendanceSnapshot | null | undefined,
  now: Date,
  minWorkedMinutes: number,
  timezone = "Asia/Karachi"
): { action: QrAction; checkout: SerializedCheckoutState | null; checkoutTooEarly: boolean; message: string } {
  const action = nextQrAction(existing);
  if (action === "complete") {
    return {
      action,
      checkout: null,
      checkoutTooEarly: false,
      message: "Attendance is already complete for today (checked in and out).",
    };
  }
  if (action === "check_out") {
    const checkout = serializeCheckoutState(existing, now, minWorkedMinutes, timezone);
    const check = canCheckOut(existing, now, minWorkedMinutes);
    return {
      action,
      checkout,
      checkoutTooEarly: !check.ok,
      message: check.ok ? "Ready to check out." : checkout.message || check.reason || "Check-out is not available yet.",
    };
  }
  return { action, checkout: null, checkoutTooEarly: false, message: "Ready to check in." };
}

function todayOf(existing: any, now: Date, policy: Policy) {
  const workedMinutes =
    existing?.workedMinutes ??
    (existing?.checkInAt && !existing?.checkOutAt ? computeWorkedMinutes(existing.checkInAt, now) : null);
  return {
    date: tzDateKey(now, policy.timezone),
    status: existing?.status ?? null,
    checkInAt: existing?.checkInAt ? new Date(existing.checkInAt).toISOString() : null,
    checkOutAt: existing?.checkOutAt ? new Date(existing.checkOutAt).toISOString() : null,
    workedMinutes: workedMinutes ?? null,
  };
}

async function loadUserOr404(id: string) {
  const user = await User.findById(id).catch(() => null);
  if (!user) throw new PersonalQrError("User account not found.", 404, "USER_NOT_FOUND");
  return user;
}

/* ------------------------------------------------------------------ */
/* Issue personal QR (Student / Staff / Mentor)                        */
/* ------------------------------------------------------------------ */

export async function issuePersonalQr(
  session: SessionUser,
  opts?: { ip?: string; now?: Date }
): Promise<{
  payload: string;
  expiresAt: string;
  ttlSeconds: number;
  action: QrAction;
  checkout: SerializedCheckoutState | null;
}> {
  if (session.role === "hr") {
    throw new PersonalQrError(
      "HR accounts do not have a personal attendance QR. HR scans other users' QR codes.",
      403,
      "HR_NO_PERSONAL_QR"
    );
  }
  await connectDB();
  const now = opts?.now ?? new Date();
  const user = await loadUserOr404(session.id);
  const assignment = await resolveAssignment(user, { actor: session, ip: opts?.ip });
  if (assignment.error) throw new PersonalQrError(assignment.error, 403, "NOT_ELIGIBLE");

  const { policy } = await getPolicy();
  const date = dayStartInTz(now, policy.timezone);
  const existing = await Attendance.findOne({ studentId: user._id, date });
  const state = personalQrState(existing, now, policy.minWorkedMinutes, policy.timezone);
  if (state.action === "complete") {
    throw new PersonalQrError(state.message, 409, "ATTENDANCE_COMPLETE", { action: state.action, checkout: null, checkoutState: null });
  }
  if (state.checkoutTooEarly) {
    throw new PersonalQrError(state.message, 409, "CHECKOUT_TOO_EARLY", {
      action: state.action,
      checkout: state.checkout,
      checkoutState: state.checkout,
    });
  }

  // Revoke any previous challenge that is still active so only the latest QR works.
  await QRChallenge.updateMany(
    { userId: user._id, consumedAt: { $exists: false }, revokedAt: { $exists: false }, expiresAt: { $gt: now } },
    { $set: { revokedAt: now } }
  );
  const challenge = generateChallenge();
  const expiresAt = new Date(now.getTime() + PERSONAL_QR_TTL_SECONDS * 1000);
  await QRChallenge.create({ challenge, userId: user._id, expiresAt });

  await audit(session, "qr.challenge_issued", "QRChallenge", challenge.slice(0, 8), { expiresAt: expiresAt.toISOString() }, opts?.ip, {
    sourceModule: "qr",
  });

  return {
    payload: signQrChallenge(challenge),
    expiresAt: expiresAt.toISOString(),
    ttlSeconds: PERSONAL_QR_TTL_SECONDS,
    action: state.action,
    checkout: state.checkout,
  };
}

/* ------------------------------------------------------------------ */
/* My-QR page data                                                     */
/* ------------------------------------------------------------------ */

export async function myQrData(session: SessionUser, opts?: { now?: Date }) {
  await connectDB();
  const now = opts?.now ?? new Date();
  const user = await loadUserOr404(session.id);
  const assignment = await resolveAssignment(user);
  const { policy } = await getPolicy();
  const date = dayStartInTz(now, policy.timezone);
  const existing = await Attendance.findOne({ studentId: user._id, date });

  const historyDocs = await Attendance.find({ studentId: user._id }).sort({ date: -1 }).limit(10).lean();
  const history = historyDocs.map((r: any) => ({
    id: String(r._id),
    date: new Date(r.date).toISOString().slice(0, 10),
    status: r.status,
    checkInAt: r.checkInAt ? new Date(r.checkInAt).toISOString() : null,
    checkOutAt: r.checkOutAt ? new Date(r.checkOutAt).toISOString() : null,
    workedMinutes: r.workedMinutes ?? null,
    method: r.method ?? null,
  }));

  // Current calendar month in the policy timezone (Karachi). Attendance dates
  // are stored as UTC midnight of the local day, so month bounds are UTC too.
  const [y, m] = tzDateKey(now, policy.timezone).split("-").map(Number);
  const monthStart = new Date(Date.UTC(y, m - 1, 1));
  const monthEnd = new Date(Date.UTC(y, m, 1));
  const monthDocs = await Attendance.find({ studentId: user._id, date: { $gte: monthStart, $lt: monthEnd } })
    .select("status")
    .lean();
  const monthly = {
    present: monthDocs.filter((r: any) => r.status === "present").length,
    late: monthDocs.filter((r: any) => r.status === "late").length,
    absent: monthDocs.filter((r: any) => r.status === "absent").length,
    total: monthDocs.length,
  };

  return {
    profile: profileOf(user, assignment),
    eligibility: { eligible: !assignment.error, error: assignment.error },
    today: {
      ...todayOf(existing, now, policy),
      shiftLabel: `${formatHHMM(policy.shiftStart)} – ${formatHHMM(policy.shiftEnd)}`,
      timezone: policy.timezone,
    },
    history,
    monthly,
  };
}

/* ------------------------------------------------------------------ */
/* HR scan: preview, then explicit confirm                             */
/* ------------------------------------------------------------------ */

/** Exported for tests: scanning is HR-only, no permission grants it to other roles. */
export function assertHrScanner(session: SessionUser) {
  // HR only — an attendance.qr.scan permission never grants non-HR scanning.
  if (session.role !== "hr") {
    throw new PersonalQrError("Only HR can scan attendance QR codes.", 403, "HR_ONLY_SCAN");
  }
}

async function logScanFailure(
  hr: SessionUser,
  reason: string,
  ip: string | undefined,
  correlationId: string,
  challengeHint?: string
) {
  await SecurityEvent.create({ type: "qr_scan_failed", userId: hr.id, ip, metadata: { reason, challengeHint } }).catch(() => {});
  await audit(null, "qr.scan_failed", "QRChallenge", challengeHint, { reason, actorId: hr.id }, ip, {
    correlationId,
    sourceModule: "qr",
  }).catch(() => {});
}

interface ValidatedScan {
  challenge: any;
  user: any;
  assignment: ResolvedAssignment;
  policy: Policy;
  date: Date;
  existing: any;
  state: ReturnType<typeof personalQrState>;
  hint: string;
}

/** Shared validation for preview + confirm. Never consumes, never writes attendance. */
async function validateScan(
  hr: SessionUser,
  payload: string,
  now: Date,
  ip: string | undefined,
  correlationId: string
): Promise<ValidatedScan> {
  assertHrScanner(hr);
  const parsedQr = parseQrPayload(payload);
  if (!parsedQr) {
    await logScanFailure(hr, "Invalid or modified QR code.", ip, correlationId);
    throw new PersonalQrError("Invalid or modified QR code.", 400, "INVALID_QR");
  }
  await connectDB();
  const hint = parsedQr.challenge.slice(0, 8);
  const fail = async (message: string, status: number, code: string): Promise<never> => {
    await logScanFailure(hr, message, ip, correlationId, hint);
    throw new PersonalQrError(message, status, code);
  };

  const challenge = await QRChallenge.findOne({ challenge: parsedQr.challenge });
  if (!challenge) return fail("Invalid or modified QR code.", 400, "INVALID_QR");
  if (challenge.consumedAt) return fail("This QR code has already been used.", 409, "QR_CONSUMED");
  if (challenge.revokedAt) return fail("This QR code was replaced by a newer one. Ask the user to refresh.", 409, "QR_REVOKED");
  if (challenge.expiresAt.getTime() <= now.getTime()) {
    return fail("QR code expired. Ask the user to refresh their QR code.", 410, "QR_EXPIRED");
  }

  const user = await User.findById(challenge.userId);
  if (!user) return fail("User account not found.", 404, "USER_NOT_FOUND");
  const assignment = await resolveAssignment(user, { actor: hr, ip });
  if (assignment.error) return fail(assignment.error, 403, "NOT_ELIGIBLE");

  const { policy } = await getPolicy();
  const date = dayStartInTz(now, policy.timezone);
  const existing = await Attendance.findOne({ studentId: user._id, date });
  const state = personalQrState(existing, now, policy.minWorkedMinutes, policy.timezone);
  return { challenge, user, assignment, policy, date, existing, state, hint };
}

/** Preview only: validates and reports who + recommended action. No consume, no write. */
export async function previewScan(hr: SessionUser, payload: string, opts?: { ip?: string; now?: Date }) {
  const now = opts?.now ?? new Date();
  const correlationId = newCorrelationId();
  const { user, assignment, policy, existing, state } = await validateScan(hr, payload, now, opts?.ip, correlationId);

  let message = state.message;
  if (state.action === "check_in" && evaluateCheckInStatus(now, policy) === "late") {
    message = "Ready to check in. This check-in will be marked late.";
  }

  return {
    user: profileOf(user, assignment),
    today: todayOf(existing, now, policy),
    recommendedAction: state.action,
    checkoutTooEarly: state.checkoutTooEarly,
    checkout: state.checkout,
    message,
  };
}

export interface ScanOptions {
  ip?: string;
  now?: Date;
  station?: string;
  campusId?: string;
}

/** Confirmation reference shown on the scanner success screen. */
export function confirmationReference(attendanceId: string, at: Date): string {
  const tail = attendanceId.replace(/[^a-zA-Z0-9]/g, "").slice(-6).toUpperCase().padStart(6, "0");
  return `ATT-${at.getUTCFullYear()}${String(at.getUTCMonth() + 1).padStart(2, "0")}${String(at.getUTCDate()).padStart(2, "0")}-${tail}`;
}

/**
 * Automatic scan transaction. The backend decides check-in vs check-out from
 * today's attendance state — HR never chooses. Atomically consumes the
 * one-time challenge; concurrent scans: exactly one wins. Re-scanning the
 * same consumed QR by the same operator returns the original result
 * (idempotent network retry) without creating a second record.
 */
export async function autoScan(hr: SessionUser, payload: string, opts?: ScanOptions) {
  return recordScan(hr, payload, undefined, opts);
}

/** Backward-compatible explicit confirm (older clients); UI no longer uses it. */
export async function confirmScan(
  hr: SessionUser,
  payload: string,
  expectedAction: "check_in" | "check_out",
  opts?: ScanOptions
) {
  return recordScan(hr, payload, expectedAction, opts);
}

async function recordScan(
  hr: SessionUser,
  payload: string,
  expectedAction: "check_in" | "check_out" | undefined,
  opts?: ScanOptions
) {
  const now = opts?.now ?? new Date();
  const correlationId = newCorrelationId();
  // Idempotent retry: same QR + same operator returns the original result.
  assertHrScanner(hr);
  const parsed = parseQrPayload(payload);
  if (parsed) {
    await connectDB();
    const prior = await QRChallenge.findOne({ challenge: parsed.challenge });
    if (prior?.consumedAt && prior.result?.action && String(prior.consumedBy) === hr.id) {
      const priorUser = await User.findById(prior.userId);
      const priorAtt = prior.result.attendanceId ? await Attendance.findById(prior.result.attendanceId) : null;
      if (priorUser) {
        const priorAssignment = await resolveAssignment(priorUser, { actor: hr, ip: opts?.ip });
        return {
          user: profileOf(priorUser, priorAssignment),
          action: prior.result.action,
          status: prior.result.status ?? priorAtt?.status ?? null,
          checkInAt: priorAtt?.checkInAt ? new Date(priorAtt.checkInAt).toISOString() : null,
          checkOutAt: priorAtt?.checkOutAt ? new Date(priorAtt.checkOutAt).toISOString() : null,
          workedMinutes: priorAtt?.workedMinutes ?? null,
          at: new Date(prior.result.at).toISOString(),
          campus: priorAssignment.campus ? { id: String(priorAssignment.campus._id), name: priorAssignment.campus.name } : null,
          station: prior.result.station ?? opts?.station ?? "Main Entrance",
          confirmationRef: prior.result.confirmationRef ?? null,
          duplicate: true,
          message: "This QR was already recorded. No duplicate attendance was created.",
        };
      }
    }
  }
  const { challenge, user, assignment, policy, date, existing, state, hint } = await validateScan(
    hr,
    payload,
    now,
    opts?.ip,
    correlationId
  );

  const station = (opts?.station || "Main Entrance").slice(0, 80);
  if (opts?.campusId && assignment.campus && String(assignment.campus._id) !== opts.campusId) {
    const message = `This user belongs to ${assignment.campus.name}, not the selected campus.`;
    await logScanFailure(hr, message, opts?.ip, correlationId, hint);
    throw new PersonalQrError(message, 403, "WRONG_CAMPUS");
  }
  if (state.action !== "complete" && expectedAction && state.action !== expectedAction) {
    const message = "Attendance state changed since the preview. Scan the QR code again to see the current state.";
    await logScanFailure(hr, message, opts?.ip, correlationId, hint);
    throw new PersonalQrError(message, 409, "STATE_CHANGED");
  }
  if (state.checkoutTooEarly) {
    await logScanFailure(hr, state.message, opts?.ip, correlationId, hint);
    throw new PersonalQrError(state.message, 409, "CHECKOUT_TOO_EARLY", {
      action: state.action,
      checkout: state.checkout,
      checkoutState: state.checkout,
    });
  }

  // Atomic one-time consumption. If two confirms race, exactly one update succeeds.
  const consumed = await QRChallenge.findOneAndUpdate(
    {
      _id: challenge._id,
      consumedAt: { $exists: false },
      revokedAt: { $exists: false },
      expiresAt: { $gt: now },
    },
    { $set: { consumedAt: now, consumedBy: hr.id } },
    { returnDocument: "after" }
  );
  if (!consumed) {
    const message = "This QR code was already used or expired.";
    await logScanFailure(hr, message, opts?.ip, correlationId, hint);
    throw new PersonalQrError(message, 409, "QR_CONSUMED");
  }

  const action = state.action;
  const reference = confirmationReference(String(existing?._id || challenge._id), now);
  if (action === "complete") {
    await QRChallenge.updateOne(
      { _id: consumed._id },
      { $set: { result: { action, attendanceId: existing?._id, status: existing?.status, at: now, station, campusId: assignment.campus?._id, confirmationRef: reference } } }
    );
    return {
      user: profileOf(user, assignment),
      action,
      status: existing?.status ?? null,
      checkInAt: existing?.checkInAt ? new Date(existing.checkInAt).toISOString() : null,
      checkOutAt: existing?.checkOutAt ? new Date(existing.checkOutAt).toISOString() : null,
      workedMinutes: existing?.workedMinutes ?? null,
      at: now.toISOString(),
      campus: assignment.campus ? { id: String(assignment.campus._id), name: assignment.campus.name } : null,
      station,
      confirmationRef: reference,
      message: "Today's attendance is complete.",
    };
  }
  let item: any;
  let status: string;

  if (action === "check_in") {
    const checkInStatus = evaluateCheckInStatus(now, policy);
    status = checkInStatus;
    const fields = {
      status: checkInStatus,
      checkInAt: now,
      method: "qr" as const,
      markedBy: hr.id,
      checkInGeo: { verified: true, method: "qr", issuedBy: hr.id, at: now },
      scannerStation: station,
      confirmationRef: reference,
      policySnapshot: { timezone: policy.timezone, shiftStart: policy.shiftStart, shiftEnd: policy.shiftEnd, minWorkedMinutes: policy.minWorkedMinutes },
      ...(assignment.batchId ? { batchId: assignment.batchId } : {}),
      ...(assignment.bootcamp ? { bootcampId: assignment.bootcamp._id } : {}),
      ...(assignment.campus ? { campusId: assignment.campus._id } : {}),
    };
    if (existing) {
      item = await Attendance.findOneAndUpdate(
        { _id: existing._id, $or: [{ checkInAt: { $exists: false } }, { checkInAt: null }] },
        { $set: fields },
        { returnDocument: "after" }
      );
      if (!item) throw new PersonalQrError("This user already checked in a moment ago.", 409, "ALREADY_CHECKED_IN");
    } else {
      try {
        item = await Attendance.create({ studentId: user._id, date, ...fields });
      } catch (e: any) {
        if (e?.code === 11000) throw new PersonalQrError("This user already checked in a moment ago.", 409, "ALREADY_CHECKED_IN");
        throw e; // DB failure: no fake success.
      }
    }
  } else {
    const workedMinutes = computeWorkedMinutes(existing.checkInAt, now);
    item = await Attendance.findOneAndUpdate(
      {
        _id: existing._id,
        checkInAt: { $exists: true, $ne: null, $lte: now },
        $or: [{ checkOutAt: { $exists: false } }, { checkOutAt: null }],
      },
      {
        $set: {
          checkOutAt: now,
          workedMinutes,
          method: "qr",
          markedBy: hr.id,
          scannerStation: station,
          confirmationRef: reference,
          checkOutGeo: { verified: true, method: "qr", issuedBy: hr.id, at: now },
        },
      },
      { returnDocument: "after" }
    );
    if (!item) throw new PersonalQrError("This user already checked out a moment ago.", 409, "ALREADY_CHECKED_OUT");
    status = item.status;
  }

  await QRChallenge.updateOne(
    { _id: consumed._id },
    { $set: { result: { action, attendanceId: item._id, status, at: now, station, campusId: assignment.campus?._id, confirmationRef: reference } } }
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
    actorId: hr.id,
    correlationId,
  });
  await audit(
    hr,
    "qr.scan_success",
    "User",
    user._id.toString(),
    { action, status, attendanceId: item._id.toString(), challengeHint: hint, scanner: hr.id, station, confirmationRef: reference, automatic: !expectedAction },
    opts?.ip,
    { correlationId, sourceModule: "qr" }
  );
  const timeLabel = now.toLocaleTimeString("en-GB", { timeZone: policy.timezone, hour: "2-digit", minute: "2-digit" });
  await notifyUser(user._id.toString(), {
    title: action === "check_in" ? "Attendance marked: checked in" : "Attendance marked: checked out",
    body:
      action === "check_in"
        ? `You checked in at ${timeLabel}${status === "late" ? " (late)" : ""}.`
        : `You checked out at ${timeLabel}.`,
    type: "attendance",
    link: `/${user.role}/attendance`,
    email: false,
  });

  return {
    user: profileOf(user, assignment),
    action,
    status,
    checkInAt: item.checkInAt ? new Date(item.checkInAt).toISOString() : null,
    checkOutAt: item.checkOutAt ? new Date(item.checkOutAt).toISOString() : null,
    workedMinutes: item.workedMinutes ?? null,
    at: now.toISOString(),
    campus: assignment.campus ? { id: String(assignment.campus._id), name: assignment.campus.name } : null,
    station,
    confirmationRef: reference,
    message:
      action === "check_in"
        ? `${user.name} checked in${status === "late" ? " (late)" : ""}.`
        : `${user.name} checked out.`,
  };
}
