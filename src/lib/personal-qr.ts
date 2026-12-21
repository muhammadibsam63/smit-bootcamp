import { Batch, Bootcamp, Campus, Enrollment } from "@/lib/models/Academic";
import { ensureStudentEnrollment } from "@/lib/enrollment-repair";
import type { SessionUser } from "@/lib/auth/session";
import { tzDateKey } from "@/lib/attendance";
import type { Policy } from "@/lib/attendance-server";
import {
  canCheckOut,
  checkoutState,
  computeWorkedMinutes,
  nextQrAction,
  type AttendanceSnapshot,
} from "@/lib/attendance-rules";

/**
 * Shared attendance eligibility + state machine.
 *
 * HR displays a dynamic session QR; Student / Mentor / Staff scan it.
 * See src/lib/attendance-session.ts for the session/scan engine.
 */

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
  if (role === "hr") return "HR accounts display the attendance QR. Students, mentors and staff scan it.";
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

export interface ResolvedAssignment {
  error: string | null;
  batch: any | null;
  bootcamp: any | null;
  campus: any | null;
  batchId: any | undefined;
}

/** Loads enrollment / batch / bootcamp facts for a user document and applies eligibilityError. */
export async function resolveAssignment(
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
export function profileOf(user: any, assignment: ResolvedAssignment) {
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

/** Pure next-action decision for attendance, including check-out-too-early. */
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

export function todayOf(existing: any, now: Date, policy: Policy) {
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


/** Confirmation reference shown on the scanner success screen. */
export function confirmationReference(attendanceId: string, at: Date): string {
  const tail = attendanceId.replace(/[^a-zA-Z0-9]/g, "").slice(-6).toUpperCase().padStart(6, "0");
  return `ATT-${at.getUTCFullYear()}${String(at.getUTCMonth() + 1).padStart(2, "0")}${String(at.getUTCDate()).padStart(2, "0")}-${tail}`;
}
