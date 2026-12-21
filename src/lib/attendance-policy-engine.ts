import { parseHHMM, tzDateKey, minutesOfDayInTz } from "@/lib/attendance";

/**
 * Enterprise attendance policy engine (pure — no DB, no I/O).
 *
 * A policy can be defined at several scopes. Resolution is FIELD-LEVEL:
 * each field is taken from the highest-priority scope that defines it.
 *
 * Priority (highest first): user > role > batch > bootcamp > campus > org.
 * Batch and bootcamp sit in the same tier in the product spec; batch wins a
 * direct conflict because it is the more specific grouping (a batch belongs
 * to exactly one bootcamp). If two active policies exist for the SAME scope
 * and both define a field with different values, the most recently updated
 * one wins and the conflict is reported in `conflicts` — it is never silent.
 *
 * Times are "HH:MM" wall-clock in the policy timezone. A shift whose end is
 * <= its start crosses midnight: the attendance date is the date the shift
 * STARTED, and the after-midnight part belongs to that same attendance day.
 */

export type PolicyScopeType = "org" | "campus" | "bootcamp" | "batch" | "role" | "user";
export type EarlyCheckoutRule = "allow" | "flag" | "reject";
export type MissingCheckoutPolicy = "flag" | "absent" | "pending_review" | "auto_checkout";
export type NonWorkingDayHandling = "skip" | "require" | "optional";

export interface AttendancePolicyFields {
  shiftStart: string; // "HH:MM"
  shiftEnd: string; // "HH:MM", <= shiftStart means overnight
  /** Check-in opens this many minutes before shift start. */
  checkInOpensMinutesBefore: number;
  /** Grace after shift start; lateMinutes are counted only beyond grace. */
  graceMinutes: number;
  /**
   * Extra tolerance beyond grace before the classification becomes "Late".
   * 0 (default) = any minute past grace is Late. lateMinutes are still
   * reported from grace, so HR can see the real delay either way.
   */
  lateThresholdMinutes: number;
  /** Minimum completed duration; also gates check-out when rule = "reject". */
  minDurationMinutes: number;
  /** Earliest wall-clock check-out time "HH:MM", or null for none. */
  earliestCheckout: string | null;
  /**
   * reject = check-out before earliestCheckout / minDuration is refused
   *          (code CHECKOUT_NOT_YET_AVAILABLE) — the pre-enterprise behaviour.
   * flag   = allowed, classified "Early Checkout".
   * allow  = allowed, classified normally ("Completed").
   */
  earlyCheckoutRule: EarlyCheckoutRule;
  /** Cap for a single session's counted duration, or null. */
  maxDurationMinutes: number | null;
  /** Wall-clock deadline "HH:MM" by which check-out must happen, or null. */
  checkoutDeadline: string | null;
  missingCheckoutPolicy: MissingCheckoutPolicy;
  /** Allow a second check-in after check-out on the same attendance day. */
  multipleSessions: boolean;
  overtimeEnabled: boolean;
  /** Duration beyond this many minutes counts as overtime; null = scheduled shift length. */
  overtimeThresholdMinutes: number | null;
  holidayHandling: NonWorkingDayHandling;
  weeklyOffHandling: NonWorkingDayHandling;
  /** 0 = Sunday … 6 = Saturday, in the policy timezone. */
  weeklyOffDays: number[];
  timezone: string;
}

export type ResolvedPolicy = AttendancePolicyFields;

export interface ScopedPolicyCandidate extends Partial<AttendancePolicyFields> {
  id?: string;
  name?: string;
  scopeType: PolicyScopeType;
  /** Role name for scope "role", ObjectId string for user/batch/bootcamp/campus, null for org. */
  scopeId?: string | null;
  active?: boolean;
  updatedAt?: Date | string | null;
}

export interface PolicyContext {
  userId?: string | null;
  role?: string | null;
  batchId?: string | null;
  bootcampId?: string | null;
  campusId?: string | null;
}

export const DEFAULT_POLICY: ResolvedPolicy = {
  shiftStart: "17:00",
  shiftEnd: "23:00",
  checkInOpensMinutesBefore: 30,
  graceMinutes: 15,
  lateThresholdMinutes: 0,
  minDurationMinutes: 120,
  earliestCheckout: null,
  earlyCheckoutRule: "reject",
  maxDurationMinutes: null,
  checkoutDeadline: null,
  missingCheckoutPolicy: "flag",
  multipleSessions: false,
  overtimeEnabled: true,
  overtimeThresholdMinutes: null,
  holidayHandling: "skip",
  weeklyOffHandling: "skip",
  weeklyOffDays: [],
  timezone: "Asia/Karachi",
};

const POLICY_FIELDS = Object.keys(DEFAULT_POLICY) as (keyof AttendancePolicyFields)[];

/** Higher number wins. */
const SCOPE_PRIORITY: Record<PolicyScopeType, number> = {
  org: 0,
  campus: 1,
  bootcamp: 2,
  batch: 3,
  role: 4,
  user: 5,
};

function scopeMatches(c: ScopedPolicyCandidate, ctx: PolicyContext): boolean {
  if (c.active === false) return false;
  const id = c.scopeId ? String(c.scopeId) : null;
  switch (c.scopeType) {
    case "org":
      return true;
    case "campus":
      return !!id && id === (ctx.campusId ? String(ctx.campusId) : null);
    case "bootcamp":
      return !!id && id === (ctx.bootcampId ? String(ctx.bootcampId) : null);
    case "batch":
      return !!id && id === (ctx.batchId ? String(ctx.batchId) : null);
    case "role":
      return !!id && id === (ctx.role ?? null);
    case "user":
      return !!id && id === (ctx.userId ? String(ctx.userId) : null);
    default:
      return false;
  }
}

export interface PolicyResolution {
  policy: ResolvedPolicy;
  /** Which scope supplied each field, e.g. { shiftStart: "batch:<id>" }. */
  sources: Partial<Record<keyof AttendancePolicyFields, string>>;
  /** Human-readable same-scope conflicts; the newer policy won each one. */
  conflicts: string[];
}

/**
 * Resolve the effective policy for a person. `orgDefault` is the legacy
 * AttendanceSettings singleton mapped onto policy fields; org-scope policy
 * documents override it field by field, then campus → … → user.
 */
export function resolvePolicy(
  candidates: ScopedPolicyCandidate[],
  ctx: PolicyContext,
  orgDefault?: Partial<AttendancePolicyFields> | null
): PolicyResolution {
  const policy: ResolvedPolicy = { ...DEFAULT_POLICY, weeklyOffDays: [...DEFAULT_POLICY.weeklyOffDays] };
  const sources: PolicyResolution["sources"] = {};
  const conflicts: string[] = [];

  const apply = (fields: Partial<AttendancePolicyFields>, label: string, priority: number, seen: Map<string, { priority: number; label: string; value: unknown }>) => {
    for (const field of POLICY_FIELDS) {
      const value = fields[field];
      if (value === undefined) continue;
      const prev = seen.get(field);
      if (prev && prev.priority === priority && JSON.stringify(prev.value) !== JSON.stringify(value)) {
        conflicts.push(
          `${field}: conflicting ${label.split(":")[0]}-scope policies (${prev.label} vs ${label}); most recently updated (${label}) wins.`
        );
      }
      (policy as any)[field] = Array.isArray(value) ? [...value] : value;
      sources[field] = label;
      seen.set(field, { priority, label, value });
    }
  };

  const seen = new Map<string, { priority: number; label: string; value: unknown }>();
  if (orgDefault) apply(orgDefault, "org:settings", SCOPE_PRIORITY.org, seen);

  const applicable = candidates
    .filter((c) => scopeMatches(c, ctx))
    .sort((a, b) => {
      const byPriority = SCOPE_PRIORITY[a.scopeType] - SCOPE_PRIORITY[b.scopeType];
      if (byPriority !== 0) return byPriority;
      // Same scope: oldest first so the most recently updated is applied last and wins.
      const at = a.updatedAt ? new Date(a.updatedAt).getTime() : 0;
      const bt = b.updatedAt ? new Date(b.updatedAt).getTime() : 0;
      return at - bt;
    });

  for (const c of applicable) {
    const label = c.scopeType === "org" ? "org" : `${c.scopeType}:${c.scopeId ?? ""}`;
    apply(c, label, SCOPE_PRIORITY[c.scopeType], seen);
  }
  return { policy, sources, conflicts };
}

/* ------------------------------------------------------------------ */
/* Wall-clock <-> instant conversion in the policy timezone            */
/* ------------------------------------------------------------------ */

/** UTC instant of wall-clock `hhmm` on calendar date `dateKey` (YYYY-MM-DD) in `tz`. */
export function instantForWallClock(dateKey: string, hhmm: string, tz: string): Date {
  const mins = parseHHMM(hhmm);
  const hh = Math.floor(mins / 60) % 24;
  const mm = mins % 60;
  // Start from the naive UTC guess, then correct by the tz offset at that guess (twice for DST edges).
  let guess = Date.UTC(
    Number(dateKey.slice(0, 4)),
    Number(dateKey.slice(5, 7)) - 1,
    Number(dateKey.slice(8, 10)),
    hh,
    mm
  );
  for (let i = 0; i < 2; i++) {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).formatToParts(new Date(guess));
    const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
    const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour") % 24, get("minute"), get("second"));
    const wanted = Date.UTC(Number(dateKey.slice(0, 4)), Number(dateKey.slice(5, 7)) - 1, Number(dateKey.slice(8, 10)), hh, mm);
    const diff = wanted - asUtc;
    if (diff === 0) break;
    guess += diff;
  }
  return new Date(guess);
}

export function addDaysToKey(dateKey: string, delta: number): string {
  const d = new Date(`${dateKey}T12:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

export function isOvernightPolicy(policy: Pick<ResolvedPolicy, "shiftStart" | "shiftEnd">): boolean {
  return parseHHMM(policy.shiftEnd) <= parseHHMM(policy.shiftStart);
}

export interface ShiftWindow {
  dateKey: string;
  overnight: boolean;
  opensAt: Date;
  startAt: Date;
  endAt: Date;
  earliestCheckoutAt: Date | null;
  checkoutDeadlineAt: Date | null;
  scheduledMinutes: number;
}

/** Concrete instants for the shift that starts on `dateKey`. Handles midnight crossing. */
export function shiftWindow(policy: ResolvedPolicy, dateKey: string): ShiftWindow {
  const tz = policy.timezone || DEFAULT_POLICY.timezone;
  const overnight = isOvernightPolicy(policy);
  const startAt = instantForWallClock(dateKey, policy.shiftStart, tz);
  let endAt = instantForWallClock(dateKey, policy.shiftEnd, tz);
  if (endAt.getTime() <= startAt.getTime()) endAt = new Date(endAt.getTime() + 24 * 3600_000);
  const opensAt = new Date(startAt.getTime() - Math.max(0, policy.checkInOpensMinutesBefore) * 60_000);

  let earliestCheckoutAt: Date | null = null;
  if (policy.earliestCheckout) {
    earliestCheckoutAt = instantForWallClock(dateKey, policy.earliestCheckout, tz);
    // Overnight shift: an earliest-checkout clock time before the start
    // (e.g. 05:00 for a 22:00–06:00 shift) belongs to the next calendar day.
    if (overnight && parseHHMM(policy.earliestCheckout) < parseHHMM(policy.shiftStart)) {
      earliestCheckoutAt = new Date(earliestCheckoutAt.getTime() + 24 * 3600_000);
    }
  }

  let checkoutDeadlineAt: Date | null = null;
  if (policy.checkoutDeadline) {
    checkoutDeadlineAt = instantForWallClock(dateKey, policy.checkoutDeadline, tz);
    // A deadline is always at/after shift end; roll forward a day if needed
    // (e.g. 01:00 deadline for a 17:00–23:00 shift, or 07:00 for 22:00–06:00).
    while (checkoutDeadlineAt.getTime() < endAt.getTime()) {
      checkoutDeadlineAt = new Date(checkoutDeadlineAt.getTime() + 24 * 3600_000);
    }
  }

  return {
    dateKey,
    overnight,
    opensAt,
    startAt,
    endAt,
    earliestCheckoutAt,
    checkoutDeadlineAt,
    scheduledMinutes: Math.round((endAt.getTime() - startAt.getTime()) / 60_000),
  };
}

/**
 * Attendance date (YYYY-MM-DD) an instant belongs to under this policy.
 * For an overnight shift, the after-midnight segment (up to shift end)
 * belongs to the previous calendar date — the date the shift started.
 */
export function attendanceDateKeyForInstant(now: Date, policy: ResolvedPolicy): string {
  const tz = policy.timezone || DEFAULT_POLICY.timezone;
  const key = tzDateKey(now, tz);
  if (isOvernightPolicy(policy)) {
    const mins = minutesOfDayInTz(now, tz);
    if (mins <= parseHHMM(policy.shiftEnd)) return addDaysToKey(key, -1);
  }
  return key;
}

export function isWeeklyOff(dateKey: string, policy: ResolvedPolicy): boolean {
  if (!policy.weeklyOffDays?.length) return false;
  const dow = new Date(`${dateKey}T12:00:00.000Z`).getUTCDay();
  return policy.weeklyOffDays.includes(dow);
}

/* ------------------------------------------------------------------ */
/* Classification                                                      */
/* ------------------------------------------------------------------ */

export type AttendanceClassification =
  | "Present"
  | "On Time"
  | "Late"
  | "Early Checkout"
  | "Completed"
  | "Missing Checkout"
  | "Absent"
  | "Approved Leave"
  | "Excused"
  | "Pending Review"
  | "Holiday"
  | "Weekly Off"
  // Two extra states so "absent" is never claimed before the window closes:
  | "Not Yet Expected"
  | "Awaiting Check-In";

export interface ClassificationInput {
  dateKey: string;
  checkInAt?: Date | string | null;
  checkOutAt?: Date | string | null;
  /** Stored Attendance.status, when a record exists. */
  status?: string | null;
  leaveStatus?: "approved" | "pending" | "rejected" | null;
  excused?: boolean;
  /** Non-working day covering this date, if any. */
  nonWorkingDay?: "holiday" | "weekly_off" | null;
  /** An open attendance exception / pending correction exists for this day. */
  hasOpenException?: boolean;
}

export interface Classification {
  classification: AttendanceClassification;
  /** max(0, check-in − shift start − grace), whole minutes. 0 when not checked in / on time. */
  lateMinutes: number;
  isLate: boolean;
  /** Minutes checked out before the earliest allowed check-out / min duration. */
  earlyCheckoutMinutes: number;
  /** Completed duration only — null until check-out exists. Capped at maxDurationMinutes when set. */
  durationMinutes: number | null;
  overtimeMinutes: number;
  flags: string[];
}

export function classifyAttendance(input: ClassificationInput, policy: ResolvedPolicy, now: Date): Classification {
  const win = shiftWindow(policy, input.dateKey);
  const checkIn = input.checkInAt ? new Date(input.checkInAt) : null;
  const checkOut = input.checkOutAt ? new Date(input.checkOutAt) : null;
  const flags: string[] = [];

  const lateMinutes = checkIn
    ? Math.max(0, Math.floor((checkIn.getTime() - win.startAt.getTime()) / 60_000) - Math.max(0, policy.graceMinutes))
    : 0;
  const isLate = !!checkIn && lateMinutes > Math.max(0, policy.lateThresholdMinutes);

  let durationMinutes: number | null = null;
  let earlyCheckoutMinutes = 0;
  let overtimeMinutes = 0;
  if (checkIn && checkOut && checkOut.getTime() >= checkIn.getTime()) {
    const raw = Math.round((checkOut.getTime() - checkIn.getTime()) / 60_000);
    durationMinutes = policy.maxDurationMinutes != null ? Math.min(raw, policy.maxDurationMinutes) : raw;
    if (policy.maxDurationMinutes != null && raw > policy.maxDurationMinutes) flags.push("duration_capped");
    const minByDuration = Math.max(0, policy.minDurationMinutes - raw);
    const minByClock = win.earliestCheckoutAt
      ? Math.max(0, Math.ceil((win.earliestCheckoutAt.getTime() - checkOut.getTime()) / 60_000))
      : 0;
    earlyCheckoutMinutes = Math.max(minByDuration, minByClock);
    if (policy.overtimeEnabled) {
      const threshold = policy.overtimeThresholdMinutes ?? win.scheduledMinutes;
      overtimeMinutes = Math.max(0, durationMinutes - threshold);
      if (overtimeMinutes > 0) flags.push("overtime");
    }
    if (win.checkoutDeadlineAt && checkOut.getTime() > win.checkoutDeadlineAt.getTime()) flags.push("checkout_after_deadline");
  }

  const base = { lateMinutes, isLate, earlyCheckoutMinutes, durationMinutes, overtimeMinutes, flags };
  const nonWorking = input.nonWorkingDay ?? (isWeeklyOff(input.dateKey, policy) ? "weekly_off" : null);
  const handling = nonWorking === "holiday" ? policy.holidayHandling : policy.weeklyOffHandling;

  // Non-working day the person did not work: never absent/late.
  if (nonWorking && !checkIn && handling !== "require") {
    return { ...base, classification: nonWorking === "holiday" ? "Holiday" : "Weekly Off" };
  }
  if (nonWorking && checkIn) flags.push(nonWorking === "holiday" ? "worked_on_holiday" : "worked_on_weekly_off");

  if (!checkIn) {
    if (input.leaveStatus === "approved" || input.status === "leave")
      return { ...base, classification: "Approved Leave" };
    if (input.excused || input.status === "excused") return { ...base, classification: "Excused" };
    if (input.status === "holiday") return { ...base, classification: "Holiday" };
    if (input.status === "absent") return { ...base, classification: "Absent" };
    if (input.status === "present" || input.status === "late" || input.status === "half_day") {
      // Manually marked present without scan times.
      if (input.status === "half_day") flags.push("half_day");
      return { ...base, classification: input.status === "late" ? "Late" : "Present" };
    }
    if (input.leaveStatus === "pending" || input.hasOpenException || input.status === "pending")
      return { ...base, classification: "Pending Review" };
    if (now.getTime() < win.opensAt.getTime()) return { ...base, classification: "Not Yet Expected" };
    // Absent only once the attendance window has closed.
    const windowClosesAt = win.checkoutDeadlineAt ?? win.endAt;
    if (now.getTime() > windowClosesAt.getTime()) return { ...base, classification: "Absent" };
    return { ...base, classification: "Awaiting Check-In" };
  }

  if (!checkOut) {
    const missingAfter = win.checkoutDeadlineAt ?? win.endAt;
    if (now.getTime() > missingAfter.getTime()) {
      flags.push(`missing_checkout_policy:${policy.missingCheckoutPolicy}`);
      if (policy.missingCheckoutPolicy === "pending_review" || input.hasOpenException)
        return { ...base, classification: "Pending Review" };
      return { ...base, classification: "Missing Checkout" };
    }
    if (now.getTime() > win.endAt.getTime()) flags.push("overtime_in_progress");
    return { ...base, classification: isLate ? "Late" : "On Time" };
  }

  if (earlyCheckoutMinutes > 0 && policy.earlyCheckoutRule !== "allow") {
    flags.push("early_checkout");
    return { ...base, classification: "Early Checkout" };
  }
  if (isLate) flags.push("late");
  return { ...base, classification: "Completed" };
}

/* ------------------------------------------------------------------ */
/* State machine                                                       */
/* ------------------------------------------------------------------ */

export type AttendanceState = "NOT_STARTED" | "CHECKED_IN" | "CHECKED_OUT" | "COMPLETED";

export interface NextAction {
  state: AttendanceState;
  action: "check_in" | "check_out" | "complete" | "none";
  /** For check_out: whether it may happen right now. */
  checkoutAvailable: boolean;
  /** Earliest instant check-out becomes available (null when not applicable). */
  checkoutAvailableAt: Date | null;
  code: "CHECKOUT_NOT_YET_AVAILABLE" | "CHECKIN_NOT_YET_OPEN" | null;
  message: string;
}

export function nextAction(
  existing: { checkInAt?: Date | string | null; checkOutAt?: Date | string | null } | null | undefined,
  policy: ResolvedPolicy,
  now: Date,
  dateKey?: string
): NextAction {
  const key = dateKey ?? attendanceDateKeyForInstant(now, policy);
  const win = shiftWindow(policy, key);
  const checkIn = existing?.checkInAt ? new Date(existing.checkInAt) : null;
  const checkOut = existing?.checkOutAt ? new Date(existing.checkOutAt) : null;

  if (!checkIn) {
    if (now.getTime() < win.opensAt.getTime()) {
      return {
        state: "NOT_STARTED",
        action: "none",
        checkoutAvailable: false,
        checkoutAvailableAt: null,
        code: "CHECKIN_NOT_YET_OPEN",
        message: "Check-in is not open yet for this shift.",
      };
    }
    return {
      state: "NOT_STARTED",
      action: "check_in",
      checkoutAvailable: false,
      checkoutAvailableAt: null,
      code: null,
      message: "Ready to check in.",
    };
  }

  if (!checkOut) {
    // With rule "flag"/"allow" an early check-out is permitted (and
    // classified); only "reject" gates on min duration / earliest clock time.
    let availableAt: Date | null = null;
    if (policy.earlyCheckoutRule === "reject") {
      availableAt = new Date(checkIn.getTime() + Math.max(0, policy.minDurationMinutes) * 60_000);
      if (win.earliestCheckoutAt && win.earliestCheckoutAt.getTime() > availableAt.getTime()) {
        availableAt = win.earliestCheckoutAt;
      }
    }
    const available = !availableAt || now.getTime() >= availableAt.getTime();
    return {
      state: "CHECKED_IN",
      action: "check_out",
      checkoutAvailable: available,
      checkoutAvailableAt: availableAt,
      code: available ? null : "CHECKOUT_NOT_YET_AVAILABLE",
      message: available ? "Checkout is now available." : "Checkout is not available yet.",
    };
  }

  if (policy.multipleSessions) {
    return {
      state: "CHECKED_OUT",
      action: "check_in",
      checkoutAvailable: false,
      checkoutAvailableAt: null,
      code: null,
      message: "Checked out. Another session may be started today.",
    };
  }
  return {
    state: "COMPLETED",
    action: "complete",
    checkoutAvailable: false,
    checkoutAvailableAt: null,
    code: null,
    message: "Today's attendance is complete.",
  };
}

/** Snapshot stored on the Attendance record so history stays explainable after policy edits. */
export function policySnapshotOf(
  resolution: PolicyResolution,
  classification?: Classification | null
): Record<string, unknown> {
  return {
    ...resolution.policy,
    sources: resolution.sources,
    ...(resolution.conflicts.length ? { conflicts: resolution.conflicts } : {}),
    ...(classification
      ? {
          classification: classification.classification,
          lateMinutes: classification.lateMinutes,
          earlyCheckoutMinutes: classification.earlyCheckoutMinutes,
          overtimeMinutes: classification.overtimeMinutes,
        }
      : {}),
  };
}
