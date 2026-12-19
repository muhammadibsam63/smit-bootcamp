import { connectDB } from "@/lib/db";
import { Attendance, type AttendanceStatus } from "@/lib/models/Attendance";
import { AttendanceEvent } from "@/lib/models/AttendanceEvents";
import { User } from "@/lib/models/User";
import type { SessionUser } from "@/lib/auth/session";
import { getPolicy } from "@/lib/attendance-server";
import { computeWorkedMinutes, dateKeyToUtc } from "@/lib/attendance-rules";
import { audit } from "@/lib/audit";

export const MANUAL_STATUSES: AttendanceStatus[] = [
  "present",
  "absent",
  "late",
  "leave",
  "half_day",
  "pending",
  "holiday",
];

export function attendanceSnapshot(rec: any): Record<string, unknown> | null {
  if (!rec) return null;
  return {
    status: rec.status,
    checkInAt: rec.checkInAt ? new Date(rec.checkInAt).toISOString() : null,
    checkOutAt: rec.checkOutAt ? new Date(rec.checkOutAt).toISOString() : null,
    workedMinutes: rec.workedMinutes ?? null,
    method: rec.method,
    notes: rec.notes ?? null,
    markedBy: rec.markedBy ? String(rec.markedBy) : null,
  };
}

/** Converts a local HH:MM time on a date to a UTC Date. Asia/Karachi is UTC+5 all year. */
export function localTimeToDate(dateKey: string, hhmm: string, timezone = "Asia/Karachi"): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return null;
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(hhmm)) return null;
  if (timezone === "Asia/Karachi") return new Date(`${dateKey}T${hhmm}:00+05:00`);
  return new Date(`${dateKey}T${hhmm}:00Z`);
}

export interface ManualRecordInput {
  userId: string;
  status: string;
  checkInTime?: string;
  checkOutTime?: string;
  reason?: string;
}

export interface ManualBatchInput {
  date: string;
  batchId?: string;
  records: ManualRecordInput[];
}

export interface ManualResult {
  updated: number;
  items: unknown[];
  errors: { userId: string; error: string }[];
}

/**
 * Manual (HR / authorised staff) attendance marking with full audit history.
 * - Never overwrites silently: every change writes an AttendanceEvent with previous + next values.
 * - One record per user per day (unique index) so duplicate submissions are safe.
 */
export async function markManualBatch(
  actor: SessionUser,
  input: ManualBatchInput,
  meta?: { ip?: string; correlationId?: string }
): Promise<ManualResult> {
  await connectDB();
  const { policy } = await getPolicy();
  const dateUtc = dateKeyToUtc(input.date, policy.timezone);
  if (!dateUtc) throw new Error("INVALID_DATE");
  if (!Array.isArray(input.records) || input.records.length === 0) throw new Error("NO_RECORDS");
  if (input.records.length > 500) throw new Error("TOO_MANY_RECORDS");

  const items: unknown[] = [];
  const errors: { userId: string; error: string }[] = [];

  for (const rec of input.records) {
    try {
      if (!rec?.userId || !MANUAL_STATUSES.includes(rec.status as AttendanceStatus)) {
        errors.push({ userId: rec?.userId || "unknown", error: "Invalid status or user." });
        continue;
      }
      const user = await User.findById(rec.userId).select("name email role batchId status");
      if (!user) {
        errors.push({ userId: rec.userId, error: "User not found." });
        continue;
      }
      if (rec.checkInTime && !localTimeToDate(input.date, rec.checkInTime, policy.timezone)) {
        errors.push({ userId: rec.userId, error: "Check-in time must use HH:MM (24-hour)." });
        continue;
      }
      if (rec.checkOutTime && !localTimeToDate(input.date, rec.checkOutTime, policy.timezone)) {
        errors.push({ userId: rec.userId, error: "Check-out time must use HH:MM (24-hour)." });
        continue;
      }
      const checkInAt = rec.checkInTime ? localTimeToDate(input.date, rec.checkInTime, policy.timezone)! : undefined;
      const checkOutAt = rec.checkOutTime ? localTimeToDate(input.date, rec.checkOutTime, policy.timezone)! : undefined;
      if (checkInAt && checkOutAt && checkOutAt.getTime() < checkInAt.getTime()) {
        errors.push({ userId: rec.userId, error: "Check-out cannot be earlier than check-in." });
        continue;
      }

      const existing = await Attendance.findOne({ studentId: user._id, date: dateUtc });
      const previous = attendanceSnapshot(existing);
      const set: Record<string, unknown> = {
        status: rec.status,
        method: "manual",
        markedBy: actor.id,
      };
      if (checkInAt) set.checkInAt = checkInAt;
      if (checkOutAt) set.checkOutAt = checkOutAt;
      if (checkInAt && checkOutAt) set.workedMinutes = computeWorkedMinutes(checkInAt, checkOutAt);
      if (rec.reason) {
        set.notes = rec.reason.slice(0, 500);
      }
      const batchId = input.batchId || existing?.batchId || user.batchId || undefined;

      let item;
      if (existing) {
        item = await Attendance.findOneAndUpdate({ _id: existing._id }, { $set: set }, { returnDocument: "after" });
      } else {
        try {
          item = await Attendance.create({
            studentId: user._id,
            date: dateUtc,
            batchId,
            ...set,
          });
        } catch (e: any) {
          if (e?.code === 11000) {
            // Concurrent creation: retry as an update and keep the audit trail.
            item = await Attendance.findOneAndUpdate({ studentId: user._id, date: dateUtc }, { $set: set }, { returnDocument: "after" });
          } else throw e;
        }
      }
      if (!item) throw new Error("Could not save attendance record.");

      const next = attendanceSnapshot(item);
      await AttendanceEvent.create({
        userId: user._id,
        attendanceId: item._id,
        batchId: item.batchId,
        date: dateUtc,
        type: "manual_mark",
        source: "manual_hr",
        previous,
        next,
        reason: rec.reason || undefined,
        actorId: actor.id,
        correlationId: meta?.correlationId,
      });
      await audit(
        actor,
        "attendance.manual_marked",
        "Attendance",
        item._id.toString(),
        { userId: user._id.toString(), date: input.date, previous, next, reason: rec.reason || null, source: "Manual HR" },
        meta?.ip,
        { correlationId: meta?.correlationId, sourceModule: "attendance" }
      );
      items.push(item);
    } catch (e: any) {
      errors.push({ userId: rec.userId, error: e?.message || "Could not save record." });
    }
  }
  return { updated: items.length, items, errors };
}
