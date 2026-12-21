/**
 * Pure helpers for GET /api/hr/overview (HR dashboard data).
 * No DB / framework imports so everything here is unit-testable.
 *
 * Day-boundary convention (shared with src/lib/attendance.ts): an attendance
 * "day" in timezone `tz` is represented by the UTC-midnight Date of that
 * calendar date (see dayStartInTz). Range bounds below use that same
 * representation, so they can be compared directly against Attendance.date.
 */
import { z } from "zod";
import { DEFAULT_TZ, dayStartInTz, tzDateKey } from "./attendance";

export const OVERVIEW_RANGES = ["today", "7d", "30d", "custom"] as const;
export type OverviewRange = (typeof OVERVIEW_RANGES)[number];
export const MAX_CUSTOM_SPAN_DAYS = 366;

/**
 * Application statuses that still need HR review. The live pipeline
 * (src/app/hr/applications) is: submitted -> under_review ->
 * document_verification -> shortlisted -> test/interview -> accepted /
 * waitlisted / rejected / enrolled. "pending"/"review"/"in_review" are
 * legacy spellings kept so old rows are not silently dropped.
 */
export const PENDING_APPLICATION_STATUSES = [
  "pending",
  "submitted",
  "review",
  "in_review",
  "under_review",
  "document_verification",
] as const;

/* ---------------- Query validation ---------------- */

const DATE_ONLY_RE = /^\d{4}-\d{2}-\d{2}$/;

/** True only for a real calendar date in YYYY-MM-DD form. */
export function isValidDateKey(key: string): boolean {
  if (!DATE_ONLY_RE.test(key)) return false;
  const d = new Date(`${key}T00:00:00.000Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === key;
}

/**
 * Parse a `from`/`to` query value into a YYYY-MM-DD day key in `tz`.
 * Accepts a plain date (taken as-is) or a full ISO datetime (converted to
 * its calendar day in `tz`). Returns null for anything else.
 */
export function parseDateParam(value: string | null | undefined, tz: string = DEFAULT_TZ): string | null {
  if (!value) return null;
  const v = value.trim();
  if (DATE_ONLY_RE.test(v)) return isValidDateKey(v) ? v : null;
  // Full ISO datetime, e.g. 2026-12-01T00:00:00.000Z or with offset.
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(v)) {
    const d = new Date(v);
    if (Number.isNaN(d.getTime())) return null;
    try {
      return tzDateKey(d, tz);
    } catch {
      return null;
    }
  }
  return null;
}

export const overviewQuerySchema = z
  .object({
    range: z.enum(OVERVIEW_RANGES).default("7d"),
    from: z.string().optional(),
    to: z.string().optional(),
  })
  .superRefine((q, ctx) => {
    if (q.range !== "custom") return;
    const fromKey = parseDateParam(q.from);
    const toKey = parseDateParam(q.to);
    if (!fromKey) ctx.addIssue({ code: "custom", path: ["from"], message: "Custom range needs a valid ISO 'from' date" });
    if (!toKey) ctx.addIssue({ code: "custom", path: ["to"], message: "Custom range needs a valid ISO 'to' date" });
    if (fromKey && toKey) {
      if (fromKey > toKey)
        ctx.addIssue({ code: "custom", path: ["to"], message: "'to' must be on or after 'from'" });
      else if (daysBetweenKeys(fromKey, toKey) + 1 > MAX_CUSTOM_SPAN_DAYS)
        ctx.addIssue({ code: "custom", path: ["to"], message: `Custom range cannot span more than ${MAX_CUSTOM_SPAN_DAYS} days` });
    }
  });

export type OverviewQuery = z.infer<typeof overviewQuerySchema>;

/* ---------------- Range resolution ---------------- */

export function addDaysToKey(key: string, delta: number): string {
  const d = new Date(`${key}T12:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

export function daysBetweenKeys(fromKey: string, toKey: string): number {
  const ms = Date.parse(`${toKey}T00:00:00.000Z`) - Date.parse(`${fromKey}T00:00:00.000Z`);
  return Math.round(ms / 86_400_000);
}

/** UTC-midnight Date representing calendar day `key` (Attendance.date form). */
export function keyToDayStart(key: string): Date {
  return new Date(`${key}T00:00:00.000Z`);
}

export interface ResolvedRange {
  range: OverviewRange;
  timezone: string;
  todayKey: string;
  fromKey: string;
  toKey: string;
  /** Inclusive lower bound for Attendance.date. */
  start: Date;
  /** Exclusive upper bound for Attendance.date (day after toKey). */
  endExclusive: Date;
  /** Every day key in the range, oldest first. */
  dayKeys: string[];
  /** Day keys that are today or earlier (absent can be inferred for these). */
  elapsedDayKeys: string[];
}

/**
 * Resolve a validated query to concrete day bounds in `tz`.
 * Assumes the query already passed overviewQuerySchema; for a custom range
 * with unparseable dates it falls back to today (the route rejects those
 * with 400 before calling this).
 */
export function resolveRange(
  query: OverviewQuery,
  now: Date = new Date(),
  tz: string = DEFAULT_TZ
): ResolvedRange {
  const todayKey = tzDateKey(now, tz);
  let fromKey = todayKey;
  let toKey = todayKey;
  if (query.range === "7d") fromKey = addDaysToKey(todayKey, -6);
  else if (query.range === "30d") fromKey = addDaysToKey(todayKey, -29);
  else if (query.range === "custom") {
    fromKey = parseDateParam(query.from, tz) ?? todayKey;
    toKey = parseDateParam(query.to, tz) ?? fromKey;
    if (toKey < fromKey) toKey = fromKey;
  }
  const span = daysBetweenKeys(fromKey, toKey);
  const dayKeys = Array.from({ length: span + 1 }, (_, i) => addDaysToKey(fromKey, i));
  return {
    range: query.range,
    timezone: tz,
    todayKey,
    fromKey,
    toKey,
    start: keyToDayStart(fromKey),
    endExclusive: keyToDayStart(addDaysToKey(toKey, 1)),
    dayKeys,
    elapsedDayKeys: dayKeys.filter((k) => k <= todayKey),
  };
}

/** Today's day-start Date in `tz` (Attendance.date form). */
export function todayDayStart(now: Date = new Date(), tz: string = DEFAULT_TZ): Date {
  return dayStartInTz(now, tz);
}

/* ---------------- Attendance maths ---------------- */

/** Raw status counts for one day / period, straight from Attendance rows. */
export interface StatusCounts {
  present: number;
  late: number;
  absent: number; // explicit "absent" rows only
  leave: number; // leave + excused
  halfDay: number;
}

export const emptyStatusCounts = (): StatusCounts => ({ present: 0, late: 0, absent: 0, leave: 0, halfDay: 0 });

export function addStatus(counts: StatusCounts, status: string, n: number): void {
  if (status === "present") counts.present += n;
  else if (status === "late") counts.late += n;
  else if (status === "absent") counts.absent += n;
  else if (status === "leave" || status === "excused") counts.leave += n;
  else if (status === "half_day") counts.halfDay += n;
  // pending / holiday rows are not attendance outcomes; ignored.
}

export interface AttendanceTotals {
  present: number;
  absent: number;
  late: number;
  leave: number;
  rate: number;
}

/**
 * Fold raw counts into the overview shape. Half-day counts as present
 * (the student attended). Absent = explicit absent rows + active students
 * with no outcome row at all, per elapsed day — the same rule /api/stats
 * uses for today. `elapsedDays` is 0 for a purely future period, in which
 * case no absence is inferred.
 */
export function attendanceTotals(counts: StatusCounts, activeStudents: number, elapsedDays: number): AttendanceTotals {
  const present = counts.present + counts.halfDay;
  const marked = present + counts.late + counts.leave + counts.absent;
  const unmarked = Math.max(0, activeStudents * Math.max(0, elapsedDays) - marked);
  const absent = counts.absent + unmarked;
  return { present, absent, late: counts.late, leave: counts.leave, rate: attendanceRate(present, counts.late, absent) };
}

/** Percentage (0-100, 1 decimal) of present+late over present+late+absent. Leave is excluded. 0 when there is no data. */
export function attendanceRate(present: number, late: number, absent: number): number {
  const denom = present + late + absent;
  if (denom <= 0) return 0;
  return Math.round(((present + late) / denom) * 1000) / 10;
}

/** Short bucket label for a day key, e.g. "21 Dec". */
export function dayLabel(key: string): string {
  const d = new Date(`${key}T12:00:00.000Z`);
  return new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", day: "numeric", month: "short" }).format(d);
}

export interface TrendBucket {
  label: string;
  present: number;
  absent: number;
  late: number;
}

/**
 * Daily trend buckets for the range. Future days (custom range ending after
 * today) show zeros — absence is never inferred for a day that has not
 * happened. For range=today this is a single-day summary bucket, so bucket
 * sums always equal the period totals.
 */
export function buildTrend(
  resolved: ResolvedRange,
  countsByDayKey: Map<string, StatusCounts>,
  activeStudents: number
): TrendBucket[] {
  return resolved.dayKeys.map((key) => {
    const counts = countsByDayKey.get(key) ?? emptyStatusCounts();
    const elapsed = key <= resolved.todayKey ? 1 : 0;
    const t = attendanceTotals(counts, activeStudents, elapsed);
    return { label: dayLabel(key), present: t.present, absent: t.absent, late: t.late };
  });
}

/* ---------------- Capacity ---------------- */

/** Percentage (0-100+, 1 decimal) or null when capacity is unknown/zero. */
export function capacityUtilization(enrolled: number, capacity: number | null | undefined): number | null {
  if (!capacity || capacity <= 0) return null;
  return Math.round((enrolled / capacity) * 1000) / 10;
}

/* ---------------- System status (env presence only, never values) ---------------- */

type EnvLike = Record<string, string | undefined>;
const present = (env: EnvLike, name: string) => !!(env[name] && env[name]!.trim());

export function emailStatus(env: EnvLike): "configured" | "unknown" {
  const apiKey = present(env, "BREVO_API_KEY");
  const smtp = present(env, "BREVO_SMTP_KEY") && present(env, "BREVO_SMTP_LOGIN");
  return apiKey || smtp ? "configured" : "unknown";
}

/**
 * Cloudinary cloud names are lowercase alphanumerics with - or _. Anything
 * else (spaces, @, dots, a pasted URL/email) is a detectable misconfiguration.
 */
export function isPlausibleCloudName(value: string | undefined): boolean {
  const v = (value || "").trim().replace(/^["']|["']$/g, "");
  return /^[a-z0-9][a-z0-9_-]*$/.test(v);
}

export function cloudStorageStatus(env: EnvLike): "configured" | "error" | "unknown" {
  const names = ["CLOUDINARY_CLOUD_NAME", "CLOUDINARY_API_KEY", "CLOUDINARY_API_SECRET"];
  const set = names.filter((n) => present(env, n));
  if (set.length === 0) return "unknown";
  if (set.length < names.length) return "error"; // partially configured
  if (!isPlausibleCloudName(env.CLOUDINARY_CLOUD_NAME)) return "error";
  return "configured";
}

/* ---------------- Activity / attention mapping ---------------- */

const HREF_BY_TARGET: Record<string, string> = {
  User: "/hr/users",
  Application: "/hr/applications",
  Attendance: "/hr/attendance",
  AttendanceCorrection: "/hr/attendance",
  AttendanceSettings: "/hr/attendance",
  Batch: "/hr/batches",
  Bootcamp: "/hr/bootcamps",
  Certificate: "/hr/certificates",
  Quiz: "/hr/quizzes",
  Assignment: "/hr/assignments",
  Project: "/hr/projects",
  Report: "/hr/reports",
  Stipend: "/hr/stipends",
};

export function hrefForTarget(targetType?: string | null, action?: string | null): string {
  if (targetType && HREF_BY_TARGET[targetType]) return HREF_BY_TARGET[targetType];
  const prefix = (action || "").split(".")[0];
  const byAction: Record<string, string> = {
    user: "/hr/users",
    application: "/hr/applications",
    attendance: "/hr/attendance",
    batch: "/hr/batches",
    bootcamp: "/hr/bootcamps",
    certificate: "/hr/certificates",
    quiz: "/hr/quizzes",
    security: "/hr/security",
    auth: "/hr/security",
    password: "/hr/security",
    email: "/hr/users",
    report: "/hr/reports",
  };
  return byAction[prefix] || "/hr/audit";
}

/** "batch.student_enrolled" -> "Batch student enrolled" */
export function humanizeAction(action: string): string {
  const words = (action || "activity").replace(/[._-]+/g, " ").trim();
  if (!words) return "Activity";
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export interface AttentionItem {
  id: string;
  severity: "high" | "medium" | "low";
  title: string;
  description: string;
  createdAt: string;
  href: string;
}

export interface AttentionCounts {
  pendingApplications: number;
  unverifiedUsers: number;
  activeStudentsWithoutEnrollment: number;
  activeBatchesMissingCampusOrBootcamp: number;
  batchesOverCapacity: number;
  lateToday: number;
}

const SEVERITY_ORDER = { high: 0, medium: 1, low: 2 } as const;

/** Attention items, only for counts > 0, most severe first. */
export function buildAttention(counts: AttentionCounts, now: Date = new Date()): AttentionItem[] {
  const createdAt = now.toISOString();
  const items: AttentionItem[] = [];
  const add = (item: Omit<AttentionItem, "createdAt">, count: number) => {
    if (count > 0) items.push({ ...item, createdAt });
  };
  add(
    {
      id: "students-without-enrollment",
      severity: "high",
      title: "Active students without a batch",
      description: `${counts.activeStudentsWithoutEnrollment} active student(s) have no active enrollment. Assign them to a batch so attendance and assignments reach them.`,
      href: "/hr/student",
    },
    counts.activeStudentsWithoutEnrollment
  );
  add(
    {
      id: "batches-over-capacity",
      severity: "high",
      title: "Batches over capacity",
      description: `${counts.batchesOverCapacity} batch(es) have more active enrollments than their capacity.`,
      href: "/hr/batches",
    },
    counts.batchesOverCapacity
  );
  add(
    {
      id: "pending-applications",
      severity: "medium",
      title: "Applications waiting for review",
      description: `${counts.pendingApplications} application(s) are submitted or under review and need an HR decision.`,
      href: "/hr/applications",
    },
    counts.pendingApplications
  );
  add(
    {
      id: "unverified-users",
      severity: "medium",
      title: "Unverified user accounts",
      description: `${counts.unverifiedUsers} user account(s) have not verified their email yet.`,
      href: "/hr/users",
    },
    counts.unverifiedUsers
  );
  add(
    {
      id: "batches-missing-campus",
      severity: "medium",
      title: "Active batches missing campus/bootcamp",
      description: `${counts.activeBatchesMissingCampusOrBootcamp} active batch(es) have no campus (or bootcamp) assigned.`,
      href: "/hr/batches",
    },
    counts.activeBatchesMissingCampusOrBootcamp
  );
  add(
    {
      id: "late-today",
      severity: "low",
      title: "Late check-ins today",
      description: `${counts.lateToday} student(s) checked in late today.`,
      href: "/hr/attendance",
    },
    counts.lateToday
  );
  return items.sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);
}
