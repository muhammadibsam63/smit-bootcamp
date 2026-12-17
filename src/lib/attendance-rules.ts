import { dayStartInTz, minutesOfDayInTz, parseHHMM, shiftInfo } from "@/lib/attendance";

export interface AttendancePolicyLike {
  timezone: string;
  shiftStart: string;
  shiftEnd: string;
  graceMinutes: number;
}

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

export function canCheckOut(existing?: AttendanceSnapshot | null, now?: Date): { ok: boolean; reason?: string } {
  if (!existing?.checkInAt) return { ok: false, reason: "You have not checked in today." };
  if (existing.checkOutAt) return { ok: false, reason: "You have already checked out today." };
  if (now && new Date(existing.checkInAt).getTime() > now.getTime()) {
    return { ok: false, reason: "Check-out cannot be earlier than check-in." };
  }
  return { ok: true };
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
