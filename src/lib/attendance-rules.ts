import { dayStartInTz, minutesOfDayInTz, parseHHMM, shiftInfo } from "@/lib/attendance";

export interface AttendancePolicyLike {
  timezone: string;
  shiftStart: string;
  shiftEnd: string;
  graceMinutes: number;
}

/** Minutes before shift start / after shift end where attendance actions are allowed. */
export const QR_EARLY_MINUTES = 30;
export const QR_LATE_GRACE_MINUTES = 60;

export const ATTENDANCE_STATUSES = ["present", "absent", "late", "leave", "half_day", "pending", "holiday", "excused"] as const;
export type RuleStatus = (typeof ATTENDANCE_STATUSES)[number];

export function isOvernightShift(policy: Pick<AttendancePolicyLike, "shiftStart" | "shiftEnd">): boolean {
  return parseHHMM(policy.shiftEnd) < parseHHMM(policy.shiftStart);
}

/**
 * Central late / present decision based on server time only.
 * Overnight shifts (end < start) treat the after-midnight part as the same shift, not as late.
 */
export function evaluateCheckInStatus(now: Date, policy: AttendancePolicyLike): "present" | "late" {
  const mins = minutesOfDayInTz(now, policy.timezone);
  const start = parseHHMM(policy.shiftStart);
  const end = parseHHMM(policy.shiftEnd);
  const grace = policy.graceMinutes ?? 0;
  if (isOvernightShift(policy)) {
    // Shift window crosses midnight: [start, 24h) U [0, end]
    if (mins >= start) return mins > start + grace ? "late" : "present";
    if (mins <= end) return "present";
    return "present"; // before the shift starts
  }
  return mins > start + grace ? "late" : "present";
}

export interface AttendanceSnapshot {
  status?: string;
  checkInAt?: Date | string | null;
  checkOutAt?: Date | string | null;
  workedMinutes?: number | null;
}

export function canCheckIn(existing?: AttendanceSnapshot | null): { ok: boolean; reason?: string } {
  if (existing?.checkInAt) return { ok: false, reason: "You have already checked in today." };
  return { ok: true };
}

export function canCheckOut(
  existing?: AttendanceSnapshot | null,
  now?: Date,
  minWorkedMinutes = 0
): { ok: boolean; reason?: string } {
  if (!existing?.checkInAt) return { ok: false, reason: "You have not checked in today." };
  if (existing.checkOutAt) return { ok: false, reason: "You have already checked out today." };
  if (now && new Date(existing.checkInAt).getTime() > now.getTime()) {
    return { ok: false, reason: "Check-out cannot be earlier than check-in." };
  }
  if (now && minWorkedMinutes > 0) {
    const eligibleAt = new Date(existing.checkInAt).getTime() + minWorkedMinutes * 60000;
    if (now.getTime() < eligibleAt) {
      const remaining = Math.ceil((eligibleAt - now.getTime()) / 60000);
      const hours = Math.round((minWorkedMinutes / 60) * 10) / 10;
      return {
        ok: false,
        reason: `Your checkout becomes available after completing ${hours} hour${hours === 1 ? "" : "s"}. ${remaining} minute${remaining === 1 ? "" : "s"} remaining.`,
      };
    }
  }
  return { ok: true };
}

/** When check-out becomes available for a check-in, given the configured minimum duration. */
export function checkoutEligibleAt(checkInAt: Date | string, minWorkedMinutes: number): Date {
  return new Date(new Date(checkInAt).getTime() + Math.max(0, minWorkedMinutes) * 60000);
}

/** Check-out state for UI and APIs. Server time is always passed by the caller. */
export function checkoutState(
  existing: AttendanceSnapshot | null | undefined,
  now: Date,
  minWorkedMinutes: number,
  timezone = "Asia/Karachi"
): {
  eligible: boolean;
  eligibleAt: Date | null;
  message: string;
  action: "none" | "check_in" | "check_out" | "complete";
} {
  if (!existing?.checkInAt) {
    return { eligible: false, eligibleAt: null, message: "You have not checked in today.", action: "check_in" };
  }
  if (existing.checkOutAt) {
    return { eligible: false, eligibleAt: null, message: "Attendance is complete for today.", action: "complete" };
  }
  const eligibleAt = checkoutEligibleAt(existing.checkInAt, minWorkedMinutes);
  const check = canCheckOut(existing, now, minWorkedMinutes);
  const hours = Math.round((minWorkedMinutes / 60) * 10) / 10;
  if (!check.ok) {
    const time = new Intl.DateTimeFormat("en-GB", { timeZone: timezone, hour: "2-digit", minute: "2-digit", hour12: true }).format(eligibleAt);
    return {
      eligible: false,
      eligibleAt,
      message: `Your checkout becomes available after completing ${hours} hour${hours === 1 ? "" : "s"} (at ${time}).`,
      action: "check_out",
    };
  }
  return { eligible: true, eligibleAt, message: "Checkout is now available.", action: "check_out" };
}

export function computeWorkedMinutes(checkInAt: Date | string, checkOutAt: Date | string): number {
  const diff = new Date(checkOutAt).getTime() - new Date(checkInAt).getTime();
  return Math.max(0, Math.round(diff / 60000));
}

/** Determine the next attendance action for a user on the current day. */
export function nextQrAction(existing?: AttendanceSnapshot | null): "check_in" | "check_out" | "complete" {
  if (existing?.checkOutAt) return "complete";
  if (existing?.checkInAt) return "check_out";
  return "check_in";
}

/**
 * Checks whether `now` is inside the allowed shift window.
 * HR can allow a small early arrival and a grace after shift end. Overnight shifts are supported.
 */
export function isWithinShiftWindow(
  now: Date,
  policy: AttendancePolicyLike,
  opts?: { earlyMinutes?: number; lateMinutes?: number }
): boolean {
  const tz = policy.timezone || "Asia/Karachi";
  const mins = minutesOfDayInTz(now, tz);
  const start = parseHHMM(policy.shiftStart);
  const end = parseHHMM(policy.shiftEnd);
  if (start === end) return true;
  const early = opts?.earlyMinutes ?? 30;
  const late = opts?.lateMinutes ?? 60;
  if (isOvernightShift(policy)) return mins >= start - early || mins <= end + late;
  return mins >= start - early && mins <= end + late;
}

/** Convert a YYYY-MM-DD string into the UTC-midnight date key used for attendance records. */
export function dateKeyToUtc(dateKey: string, timezone = "Asia/Karachi"): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return null;
  const probe = new Date(`${dateKey}T12:00:00.000Z`);
  if (Number.isNaN(probe.getTime())) return null;
  return dayStartInTz(probe, timezone);
}

/** Safe shift snapshot used by APIs and UI. */
export function currentShift(now: Date, policy: AttendancePolicyLike) {
  const info = shiftInfo(now, policy);
  return { ...info, overnight: isOvernightShift(policy) };
}
