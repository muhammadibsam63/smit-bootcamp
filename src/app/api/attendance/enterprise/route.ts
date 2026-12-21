import { NextRequest } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { getSession, type SessionUser } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/permissions";
import { fail, ok, handleApiError } from "@/lib/api";
import { audit } from "@/lib/audit";
import { clientIp, consumeRateLimit } from "@/lib/rate-limit";
import { minutesOfDayInTz, tzDateKey } from "@/lib/attendance";
import { getPolicy } from "@/lib/attendance-server";
import {
  addDaysToKey,
  classifyAttendance,
  resolvePolicy,
  shiftWindow,
  type Classification,
  type ResolvedPolicy,
} from "@/lib/attendance-policy-engine";
import { Attendance } from "@/lib/models/Attendance";
import { AttendanceCorrection } from "@/lib/models/AttendancePolicy";
import { AttendanceScanLog, AttendanceSession } from "@/lib/models/AttendanceSession";
import {
  AttendanceException,
  AttendanceHoliday,
  AttendanceLeave,
  AttendancePolicyDoc,
  ScannerDevice,
} from "@/lib/models/AttendanceEnterprise";
import { Batch, Bootcamp, Campus, Enrollment } from "@/lib/models/Academic";
import { Notification } from "@/lib/models/Communication";
import { SecurityEvent } from "@/lib/models/AuditLog";
import { User } from "@/lib/models/User";

/**
 * Enterprise attendance API.
 *
 * GET  ?section=overview|live|history|analytics|security|notifications|
 *               devices|holidays|policies|exceptions|leaves
 *      &preset=today|yesterday|week|month|custom &from=YYYY-MM-DD&to=YYYY-MM-DD
 *      &role=&campusId=&bootcampId=&batchId=&status=&search=&page=&limit=
 *      HR, or attendance.read / attendance.mark permission.
 * POST { action, ... } — HR only, Zod-validated, audited.
 *
 * Overview KPIs are a snapshot of the last day of the range (today by
 * default); totalCheckIns/totalCheckOuts/rejectedScans span the full range.
 * Eligible population = active mentor/staff + active students with an active
 * enrollment. Absent is counted only for an explicit absent record or after
 * the attendance window has closed — never for not-yet-expected / leave /
 * excused / holiday people (those are reported separately in `breakdown`).
 */

const SECTIONS = [
  "overview",
  "live",
  "history",
  "analytics",
  "security",
  "notifications",
  "devices",
  "holidays",
  "policies",
  "exceptions",
  "leaves",
] as const;
type Section = (typeof SECTIONS)[number];

const oid = z.string().regex(/^[a-f0-9]{24}$/i, "Invalid id");
const dateKeyRe = /^\d{4}-\d{2}-\d{2}$/;
const dayDate = (key: string) => new Date(`${key}T00:00:00.000Z`);
const keyOf = (d: unknown) => new Date(d as any).toISOString().slice(0, 10);
const iso = (d: unknown) => (d ? new Date(d as any).toISOString() : null);

interface Range {
  preset: string;
  fromKey: string;
  toKey: string;
  fromDate: Date;
  toDate: Date;
  /** Exclusive end instant for timestamp fields (scan logs, notifications). */
  toExclusive: Date;
}

function resolveRange(sp: URLSearchParams, tz: string, now: Date): Range {
  const todayKey = tzDateKey(now, tz);
  const preset = sp.get("preset") || "today";
  let fromKey = todayKey;
  let toKey = todayKey;
  if (preset === "yesterday") {
    fromKey = toKey = addDaysToKey(todayKey, -1);
  } else if (preset === "week") {
    fromKey = addDaysToKey(todayKey, -6);
  } else if (preset === "month") {
    fromKey = `${todayKey.slice(0, 7)}-01`;
  } else if (preset === "custom") {
    const f = sp.get("from") || "";
    const t = sp.get("to") || "";
    if (dateKeyRe.test(f)) fromKey = f;
    if (dateKeyRe.test(t)) toKey = t;
    if (fromKey > toKey) [fromKey, toKey] = [toKey, fromKey];
    // Clamp absurd ranges so a single request stays bounded.
    if (dayDate(toKey).getTime() - dayDate(fromKey).getTime() > 366 * 86400_000) {
      fromKey = addDaysToKey(toKey, -366);
    }
  }
  return {
    preset,
    fromKey,
    toKey,
    fromDate: dayDate(fromKey),
    toDate: dayDate(toKey),
    toExclusive: dayDate(addDaysToKey(toKey, 1)),
  };
}

interface Person {
  id: string;
  name: string;
  email: string;
  role: string;
  avatarUrl: string | null;
  batchId: string | null;
  bootcampId: string | null;
  campusId: string | null;
  batchName: string | null;
  bootcampName: string | null;
  campusName: string | null;
  policy: ResolvedPolicy;
}

interface Context {
  now: Date;
  tz: string;
  range: Range;
  people: Person[];
  byId: Map<string, Person>;
  options: {
    campuses: { id: string; name: string }[];
    bootcamps: { id: string; name: string }[];
    batches: { id: string; name: string; code: string | null; bootcampId: string | null; campusId: string | null }[];
  };
  orgPolicy: ResolvedPolicy;
}

async function loadContext(sp: URLSearchParams): Promise<Context> {
  const now = new Date();
  const { policy: orgSettings } = await getPolicy();
  const tz = orgSettings.timezone;
  const range = resolveRange(sp, tz, now);

  const [users, enrollments, batches, bootcamps, campuses, policyDocs] = await Promise.all([
    User.find({ status: "active", deletedAt: { $exists: false }, role: { $in: ["student", "mentor", "staff"] } })
      .select("name email role batchId bootcampId campusId profile.avatarUrl")
      .limit(5000)
      .lean(),
    Enrollment.find({ status: "active" }).select("studentId batchId").lean(),
    Batch.find().select("name code bootcampId campusId status").limit(500).lean(),
    Bootcamp.find().select("name").limit(200).lean(),
    Campus.find().select("name").limit(200).lean(),
    AttendancePolicyDoc.find({ active: true }).lean(),
  ]);

  const batchById = new Map(batches.map((b: any) => [String(b._id), b]));
  const bootcampById = new Map(bootcamps.map((b: any) => [String(b._id), b]));
  const campusById = new Map(campuses.map((c: any) => [String(c._id), c]));
  const enrollmentBatch = new Map(enrollments.map((e: any) => [String(e.studentId), String(e.batchId)]));

  const orgDefault = {
    timezone: orgSettings.timezone,
    shiftStart: orgSettings.shiftStart,
    shiftEnd: orgSettings.shiftEnd,
    graceMinutes: orgSettings.graceMinutes,
    minDurationMinutes: orgSettings.minWorkedMinutes,
  };
  const orgPolicy = resolvePolicy(policyDocs as any, {}, orgDefault).policy;

  const role = sp.get("role") || "";
  const campusId = sp.get("campusId") || "";
  const bootcampId = sp.get("bootcampId") || "";
  const batchId = sp.get("batchId") || "";
  const search = (sp.get("search") || "").trim().toLowerCase();

  const people: Person[] = [];
  for (const u of users as any[]) {
    // Eligible population: students need an active enrollment.
    if (u.role === "student" && !enrollmentBatch.has(String(u._id))) continue;
    const effBatchId = enrollmentBatch.get(String(u._id)) || (u.batchId ? String(u.batchId) : null);
    const batch = effBatchId ? batchById.get(effBatchId) : null;
    const effBootcampId = batch?.bootcampId ? String(batch.bootcampId) : u.bootcampId ? String(u.bootcampId) : null;
    const effCampusId = batch?.campusId ? String(batch.campusId) : u.campusId ? String(u.campusId) : null;
    if (role && role !== "all" && u.role !== role) continue;
    if (batchId && effBatchId !== batchId) continue;
    if (bootcampId && effBootcampId !== bootcampId) continue;
    if (campusId && effCampusId !== campusId) continue;
    if (search && !`${u.name} ${u.email}`.toLowerCase().includes(search)) continue;
    people.push({
      id: String(u._id),
      name: u.name,
      email: u.email,
      role: u.role,
      avatarUrl: u.profile?.avatarUrl ?? null,
      batchId: effBatchId,
      bootcampId: effBootcampId,
      campusId: effCampusId,
      batchName: batch?.name ?? null,
      bootcampName: effBootcampId ? bootcampById.get(effBootcampId)?.name ?? null : null,
      campusName: effCampusId ? campusById.get(effCampusId)?.name ?? null : null,
      policy: resolvePolicy(
        policyDocs as any,
        { userId: String(u._id), role: u.role, batchId: effBatchId, bootcampId: effBootcampId, campusId: effCampusId },
        orgDefault
      ).policy,
    });
  }

  return {
    now,
    tz,
    range,
    people,
    byId: new Map(people.map((p) => [p.id, p])),
    options: {
      campuses: campuses.map((c: any) => ({ id: String(c._id), name: c.name })),
      bootcamps: bootcamps.map((b: any) => ({ id: String(b._id), name: b.name })),
      batches: batches.map((b: any) => ({
        id: String(b._id),
        name: b.name,
        code: b.code ?? null,
        bootcampId: b.bootcampId ? String(b.bootcampId) : null,
        campusId: b.campusId ? String(b.campusId) : null,
      })),
    },
    orgPolicy,
  };
}

/** Holidays + leave + open exceptions covering the range, keyed for classification. */
async function loadDayFacts(ctx: Context) {
  const { range } = ctx;
  const userIds = ctx.people.map((p) => p.id);
  const [holidays, leaves, exceptions] = await Promise.all([
    AttendanceHoliday.find({ date: { $gte: range.fromDate, $lte: range.toDate } }).lean(),
    AttendanceLeave.find({
      userId: { $in: userIds },
      fromDate: { $lte: range.toDate },
      toDate: { $gte: range.fromDate },
      status: { $in: ["approved", "pending"] },
    }).lean(),
    AttendanceException.find({
      userId: { $in: userIds },
      date: { $gte: range.fromDate, $lte: range.toDate },
      status: { $in: ["open", "reviewing", "clarification"] },
    })
      .select("userId date")
      .lean(),
  ]);

  const nonWorkingFor = (person: Person, dateKey: string): "holiday" | "weekly_off" | null => {
    for (const h of holidays as any[]) {
      if (keyOf(h.date) !== dateKey) continue;
      if (h.batchId && String(h.batchId) !== person.batchId) continue;
      if (h.bootcampId && String(h.bootcampId) !== person.bootcampId) continue;
      if (h.campusId && String(h.campusId) !== person.campusId) continue;
      return h.type === "weekly_off" ? "weekly_off" : "holiday";
    }
    return null;
  };
  const leaveFor = (personId: string, dateKey: string): "approved" | "pending" | null => {
    let pending = false;
    for (const l of leaves as any[]) {
      if (String(l.userId) !== personId) continue;
      if (keyOf(l.fromDate) <= dateKey && dateKey <= keyOf(l.toDate)) {
        if (l.status === "approved") return "approved";
        pending = true;
      }
    }
    return pending ? "pending" : null;
  };
  const exceptionKeys = new Set((exceptions as any[]).map((e) => `${String(e.userId)}|${keyOf(e.date)}`));
  return { holidays, leaves, nonWorkingFor, leaveFor, exceptionKeys };
}

function classifyPersonDay(
  ctx: Context,
  facts: Awaited<ReturnType<typeof loadDayFacts>>,
  person: Person,
  dateKey: string,
  record: any | null
): Classification {
  return classifyAttendance(
    {
      dateKey,
      checkInAt: record?.checkInAt ?? null,
      checkOutAt: record?.checkOutAt ?? null,
      status: record?.status ?? null,
      leaveStatus: facts.leaveFor(person.id, dateKey),
      nonWorkingDay: facts.nonWorkingFor(person, dateKey),
      hasOpenException: facts.exceptionKeys.has(`${person.id}|${dateKey}`),
    },
    person.policy,
    ctx.now
  );
}

async function rangeRecords(ctx: Context) {
  return Attendance.find({
    studentId: { $in: ctx.people.map((p) => p.id) },
    date: { $gte: ctx.range.fromDate, $lte: ctx.range.toDate },
  })
    .sort({ date: -1, checkInAt: -1 })
    .lean();
}

const personView = (p: Person) => ({
  id: p.id,
  name: p.name,
  email: p.email,
  role: p.role,
  avatarUrl: p.avatarUrl,
  batchId: p.batchId,
  batchName: p.batchName,
  bootcampId: p.bootcampId,
  bootcampName: p.bootcampName,
  campusId: p.campusId,
  campusName: p.campusName,
});

/* ---------------- GET sections ---------------- */

async function sectionOverview(ctx: Context) {
  const facts = await loadDayFacts(ctx);
  const records = await rangeRecords(ctx);
  const snapshotKey = ctx.range.toKey;
  const snapshotRecords = new Map(
    records.filter((r: any) => keyOf(r.date) === snapshotKey).map((r: any) => [String(r.studentId), r])
  );

  const students = ctx.people.filter((p) => p.role === "student");
  let presentStudents = 0;
  let absentStudents = 0;
  let lateStudents = 0;
  let onTimeStudents = 0;
  let presentMentors = 0;
  let presentStaff = 0;
  let missingCheckout = 0;
  let checkedInNow = 0;
  let checkedOutCount = 0;
  const breakdown = {
    notYetExpected: 0,
    awaitingCheckIn: 0,
    onLeave: 0,
    excused: 0,
    holiday: 0,
    weeklyOff: 0,
    earlyCheckout: 0,
    completed: 0,
    pendingReview: 0,
    missingCheckoutStudents: 0,
    eligibleMentors: ctx.people.filter((p) => p.role === "mentor").length,
    eligibleStaff: ctx.people.filter((p) => p.role === "staff").length,
    pendingExceptions: 0,
  };

  for (const person of ctx.people) {
    const record = snapshotRecords.get(person.id) ?? null;
    const c = classifyPersonDay(ctx, facts, person, snapshotKey, record);
    const attended = !!record?.checkInAt || ["present", "late", "half_day"].includes(record?.status);
    if (attended) {
      if (person.role === "student") {
        presentStudents++;
        if (c.isLate || record?.status === "late") lateStudents++;
        else onTimeStudents++;
      } else if (person.role === "mentor") presentMentors++;
      else if (person.role === "staff") presentStaff++;
      if (record?.checkInAt && !record?.checkOutAt) checkedInNow++;
      if (record?.checkOutAt) checkedOutCount++;
    }
    switch (c.classification) {
      case "Absent":
        if (person.role === "student") absentStudents++;
        break;
      case "Missing Checkout":
        missingCheckout++;
        if (person.role === "student") breakdown.missingCheckoutStudents++;
        break;
      case "Not Yet Expected":
        breakdown.notYetExpected++;
        break;
      case "Awaiting Check-In":
        breakdown.awaitingCheckIn++;
        break;
      case "Approved Leave":
        breakdown.onLeave++;
        break;
      case "Excused":
        breakdown.excused++;
        break;
      case "Holiday":
        breakdown.holiday++;
        break;
      case "Weekly Off":
        breakdown.weeklyOff++;
        break;
      case "Early Checkout":
        breakdown.earlyCheckout++;
        break;
      case "Completed":
        breakdown.completed++;
        break;
      case "Pending Review":
        breakdown.pendingReview++;
        break;
      default:
        break;
    }
  }

  const userIds = ctx.people.map((p) => p.id);
  const [rejectedScans, activeQrSessions, pendingCorrections, pendingExceptions] = await Promise.all([
    AttendanceScanLog.countDocuments({
      userId: { $in: userIds },
      action: "rejected",
      at: { $gte: ctx.range.fromDate, $lt: ctx.range.toExclusive },
    }),
    AttendanceSession.countDocuments({ status: "active" }),
    AttendanceCorrection.countDocuments({ status: "pending", userId: { $in: userIds } }),
    AttendanceException.countDocuments({ status: { $in: ["open", "reviewing", "clarification"] } }),
  ]);
  breakdown.pendingExceptions = pendingExceptions;

  const totalCheckIns = records.filter((r: any) => r.checkInAt).length;
  const totalCheckOuts = records.filter((r: any) => r.checkOutAt).length;
  const attendedTotal = presentStudents + presentMentors + presentStaff;

  return {
    date: snapshotKey,
    kpis: {
      totalStudents: students.length,
      presentStudents,
      absentStudents,
      lateStudents,
      onTimeStudents,
      missingCheckout,
      presentMentors,
      presentStaff,
      totalCheckIns,
      totalCheckOuts,
      activeQrSessions,
      rejectedScans,
      pendingCorrections,
      completionRate: attendedTotal ? Math.round((checkedOutCount / attendedTotal) * 100) : 0,
    },
    breakdown: { ...breakdown, checkedInNow, checkedOut: checkedOutCount },
    options: ctx.options,
  };
}

async function sectionLive(ctx: Context, sp: URLSearchParams) {
  const limit = Math.min(200, Math.max(1, Number(sp.get("limit")) || 50));
  const userIds = ctx.people.map((p) => p.id);
  const logs = await AttendanceScanLog.find({
    userId: { $in: userIds },
    at: { $gte: ctx.range.fromDate, $lt: ctx.range.toExclusive },
  })
    .sort({ at: -1 })
    .limit(limit)
    .lean();
  const attendanceIds = logs.map((l: any) => l.attendanceId).filter(Boolean);
  const records = attendanceIds.length
    ? await Attendance.find({ _id: { $in: attendanceIds } }).lean()
    : [];
  const recordById = new Map(records.map((r: any) => [String(r._id), r]));

  const items = logs.map((l: any) => {
    const person = ctx.byId.get(String(l.userId));
    const record = l.attendanceId ? recordById.get(String(l.attendanceId)) : null;
    const snapshot = (record?.policySnapshot ?? {}) as any;
    return {
      id: String(l._id),
      user: person ? personView(person) : { id: String(l.userId), name: "User", role: null },
      action: l.action,
      status: l.status ?? record?.status ?? null,
      classification: snapshot.classification ?? null,
      reason: l.reason ?? null,
      lateMinutes: typeof snapshot.lateMinutes === "number" ? snapshot.lateMinutes : null,
      durationMinutes: record?.workedMinutes ?? null,
      method: record?.method ?? "qr",
      reference: l.confirmationRef ?? record?.confirmationRef ?? null,
      at: iso(l.at),
    };
  });

  const todayRecords = await Attendance.find({
    studentId: { $in: userIds },
    date: dayDate(tzDateKey(ctx.now, ctx.tz)),
    checkInAt: { $exists: true, $ne: null },
    $or: [{ checkOutAt: { $exists: false } }, { checkOutAt: null }],
  })
    .sort({ checkInAt: -1 })
    .limit(100)
    .lean();
  const checkedInNow = todayRecords.map((r: any) => {
    const person = ctx.byId.get(String(r.studentId));
    return {
      user: person ? personView(person) : { id: String(r.studentId), name: "User", role: null },
      checkInAt: iso(r.checkInAt),
      status: r.status,
      reference: r.confirmationRef ?? null,
    };
  });

  return { items, checkedInNow, checkedInNowCount: checkedInNow.length };
}

async function sectionHistory(ctx: Context, sp: URLSearchParams) {
  const facts = await loadDayFacts(ctx);
  const records = await rangeRecords(ctx);
  const statusFilter = (sp.get("status") || "").trim().toLowerCase();
  const page = Math.max(1, Number(sp.get("page")) || 1);
  const limit = Math.min(200, Math.max(1, Number(sp.get("limit")) || 50));

  const rows = records
    .map((r: any) => {
      const person = ctx.byId.get(String(r.studentId));
      if (!person) return null;
      const dateKey = keyOf(r.date);
      const c = classifyPersonDay(ctx, facts, person, dateKey, r);
      return {
        id: String(r._id),
        user: personView(person),
        date: dateKey,
        status: r.status,
        classification: c.classification,
        lateMinutes: c.lateMinutes,
        earlyCheckoutMinutes: c.earlyCheckoutMinutes,
        overtimeMinutes: c.overtimeMinutes,
        durationMinutes: c.durationMinutes ?? r.workedMinutes ?? null,
        checkInAt: iso(r.checkInAt),
        checkOutAt: iso(r.checkOutAt),
        method: r.method ?? null,
        scannerStation: r.scannerStation ?? null,
        reference: r.confirmationRef ?? null,
        batchId: r.batchId ? String(r.batchId) : person.batchId,
        bootcampId: r.bootcampId ? String(r.bootcampId) : person.bootcampId,
        campusId: r.campusId ? String(r.campusId) : person.campusId,
        notes: r.notes ?? null,
      };
    })
    .filter(Boolean)
    .filter(
      (row: any) =>
        !statusFilter ||
        row.status.toLowerCase() === statusFilter ||
        row.classification.toLowerCase() === statusFilter
    ) as any[];

  const total = rows.length;
  return {
    items: rows.slice((page - 1) * limit, page * limit),
    pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
  };
}

async function sectionAnalytics(ctx: Context) {
  const facts = await loadDayFacts(ctx);
  const records = await rangeRecords(ctx);
  const userIds = ctx.people.map((p) => p.id);

  const classified = records
    .map((r: any) => {
      const person = ctx.byId.get(String(r.studentId));
      if (!person) return null;
      const dateKey = keyOf(r.date);
      return { record: r, person, dateKey, c: classifyPersonDay(ctx, facts, person, dateKey, r) };
    })
    .filter(Boolean) as any[];

  // Daily trend: attended/leave/excused from records; absent = eligible
  // people with no record/leave/holiday, only once that day's window closed.
  const trend: any[] = [];
  const byDay = new Map<string, any[]>();
  for (const row of classified) {
    if (!byDay.has(row.dateKey)) byDay.set(row.dateKey, []);
    byDay.get(row.dateKey)!.push(row);
  }
  for (let k = ctx.range.fromKey; k <= ctx.range.toKey; k = addDaysToKey(k, 1)) {
    const rows = byDay.get(k) ?? [];
    const attendedIds = new Set(rows.filter((r) => r.record.checkInAt || ["present", "late", "half_day"].includes(r.record.status)).map((r) => r.person.id));
    const leaveIds = new Set(ctx.people.filter((p) => facts.leaveFor(p.id, k) === "approved").map((p) => p.id));
    const holidayIds = new Set(ctx.people.filter((p) => facts.nonWorkingFor(p, k)).map((p) => p.id));
    const explicitAbsent = rows.filter((r) => r.record.status === "absent").length;
    const windowClosed = ctx.now.getTime() > shiftWindow(ctx.orgPolicy, k).endAt.getTime();
    const unaccounted = ctx.people.filter(
      (p) => !attendedIds.has(p.id) && !leaveIds.has(p.id) && !holidayIds.has(p.id) && !rows.some((r) => r.person.id === p.id)
    ).length;
    trend.push({
      date: k,
      eligible: ctx.people.length,
      present: attendedIds.size,
      late: rows.filter((r) => r.c.isLate && r.record.checkInAt).length,
      absent: explicitAbsent + (windowClosed ? unaccounted : 0),
      leave: leaveIds.size,
      excused: rows.filter((r) => r.record.status === "excused").length,
      holiday: holidayIds.size,
      checkIns: rows.filter((r) => r.record.checkInAt).length,
      checkOuts: rows.filter((r) => r.record.checkOutAt).length,
      missingCheckout: rows.filter((r) => r.c.classification === "Missing Checkout").length,
      earlyCheckout: rows.filter((r) => r.c.classification === "Early Checkout").length,
      overtimeMinutes: rows.reduce((sum, r) => sum + r.c.overtimeMinutes, 0),
    });
    if (trend.length >= 367) break;
  }

  const breakdownOf = (keyFn: (p: Person) => { id: string; name: string }) => {
    const map = new Map<string, any>();
    for (const row of classified) {
      const { id, name } = keyFn(row.person);
      if (!map.has(id)) {
        map.set(id, {
          id, name, records: 0, present: 0, late: 0, absent: 0, leave: 0, excused: 0,
          checkIns: 0, checkOuts: 0, lateMinutes: 0, durationMinutes: 0, completed: 0,
        });
      }
      const b = map.get(id);
      b.records++;
      if (row.record.checkInAt || ["present", "late", "half_day"].includes(row.record.status)) b.present++;
      if (row.c.isLate && row.record.checkInAt) b.late++;
      if (row.record.status === "absent") b.absent++;
      if (row.record.status === "leave") b.leave++;
      if (row.record.status === "excused") b.excused++;
      if (row.record.checkInAt) b.checkIns++;
      if (row.record.checkOutAt) b.checkOuts++;
      b.lateMinutes += row.c.lateMinutes;
      if (row.c.durationMinutes != null) {
        b.durationMinutes += row.c.durationMinutes;
        b.completed++;
      }
    }
    return [...map.values()]
      .map((b) => ({
        ...b,
        avgDurationMinutes: b.completed ? Math.round(b.durationMinutes / b.completed) : null,
        attendanceRate: b.present + b.absent ? Math.round((b.present / (b.present + b.absent)) * 100) : null,
      }))
      .sort((a, b) => b.records - a.records);
  };

  const checkInHours = Array.from({ length: 24 }, (_, hour) => ({ hour, count: 0 }));
  const checkOutHours = Array.from({ length: 24 }, (_, hour) => ({ hour, count: 0 }));
  for (const r of records as any[]) {
    if (r.checkInAt) checkInHours[Math.floor(minutesOfDayInTz(r.checkInAt, ctx.tz) / 60)].count++;
    if (r.checkOutAt) checkOutHours[Math.floor(minutesOfDayInTz(r.checkOutAt, ctx.tz) / 60)].count++;
  }

  const [corrections, rejectedScans] = await Promise.all([
    AttendanceCorrection.find({
      userId: { $in: userIds },
      createdAt: { $gte: ctx.range.fromDate, $lt: ctx.range.toExclusive },
    })
      .select("status")
      .lean(),
    AttendanceScanLog.countDocuments({
      userId: { $in: userIds },
      action: "rejected",
      at: { $gte: ctx.range.fromDate, $lt: ctx.range.toExclusive },
    }),
  ]);

  return {
    trend,
    byRole: breakdownOf((p) => ({ id: p.role, name: p.role })),
    byBootcamp: breakdownOf((p) => ({ id: p.bootcampId ?? "unassigned", name: p.bootcampName ?? "Unassigned" })),
    byBatch: breakdownOf((p) => ({ id: p.batchId ?? "unassigned", name: p.batchName ?? "Unassigned" })),
    byCampus: breakdownOf((p) => ({ id: p.campusId ?? "unassigned", name: p.campusName ?? "Unassigned" })),
    counts: {
      late: classified.filter((r) => r.c.isLate && r.record.checkInAt).length,
      lateMinutes: classified.reduce((s, r) => s + r.c.lateMinutes, 0),
      earlyCheckout: classified.filter((r) => r.c.classification === "Early Checkout").length,
      missingCheckout: classified.filter((r) => r.c.classification === "Missing Checkout").length,
      absence: trend.reduce((s, d) => s + d.absent, 0),
      overtime: classified.filter((r) => r.c.overtimeMinutes > 0).length,
      overtimeMinutes: classified.reduce((s, r) => s + r.c.overtimeMinutes, 0),
      corrections: corrections.length,
      correctionsPending: corrections.filter((c: any) => c.status === "pending").length,
      correctionsApproved: corrections.filter((c: any) => c.status === "approved").length,
      correctionsRejected: corrections.filter((c: any) => c.status === "rejected").length,
      rejectedScans,
    },
    hourDistribution: { checkIn: checkInHours, checkOut: checkOutHours },
    options: ctx.options,
  };
}

async function sectionSecurity(ctx: Context, sp: URLSearchParams) {
  const limit = Math.min(200, Math.max(1, Number(sp.get("limit")) || 50));
  const userIds = ctx.people.map((p) => p.id);
  const rejected = await AttendanceScanLog.find({
    userId: { $in: userIds },
    action: "rejected",
    at: { $gte: ctx.range.fromDate, $lt: ctx.range.toExclusive },
  })
    .sort({ at: -1 })
    .limit(1000)
    .lean();

  const byReason = new Map<string, number>();
  const byUser = new Map<string, { count: number; lastAt: Date; reasons: Set<string> }>();
  for (const l of rejected as any[]) {
    const reason = l.reason || "Unknown";
    byReason.set(reason, (byReason.get(reason) ?? 0) + 1);
    const entry = byUser.get(String(l.userId)) ?? { count: 0, lastAt: l.at, reasons: new Set<string>() };
    entry.count++;
    if (new Date(l.at) > new Date(entry.lastAt)) entry.lastAt = l.at;
    entry.reasons.add(reason);
    byUser.set(String(l.userId), entry);
  }

  const securityEvents = await SecurityEvent.find({
    createdAt: { $gte: ctx.range.fromDate, $lt: ctx.range.toExclusive },
    type: /attendance|qr/i,
  })
    .select("type")
    .limit(2000)
    .lean()
    .catch(() => []);
  const eventsByType = new Map<string, number>();
  for (const e of securityEvents as any[]) eventsByType.set(e.type, (eventsByType.get(e.type) ?? 0) + 1);

  return {
    totalRejected: rejected.length,
    byReason: [...byReason.entries()]
      .map(([reason, count]) => ({ reason, count }))
      .sort((a, b) => b.count - a.count),
    riskFlags: [...byUser.entries()]
      .filter(([, v]) => v.count >= 3)
      .map(([userId, v]) => {
        const person = ctx.byId.get(userId);
        return {
          user: person ? personView(person) : { id: userId, name: "User", role: null },
          rejectedCount: v.count,
          risk: v.count >= 5 ? "high" : "medium",
          lastAt: iso(v.lastAt),
          reasons: [...v.reasons],
        };
      })
      .sort((a, b) => b.rejectedCount - a.rejectedCount),
    // No raw tokens / request ids are ever stored on scan logs or returned here.
    recent: rejected.slice(0, limit).map((l: any) => {
      const person = ctx.byId.get(String(l.userId));
      return {
        id: String(l._id),
        user: person ? personView(person) : { id: String(l.userId), name: "User", role: null },
        reason: l.reason ?? null,
        at: iso(l.at),
      };
    }),
    securityEventsByType: [...eventsByType.entries()].map(([type, count]) => ({ type, count })),
  };
}

async function sectionNotifications(session: SessionUser, sp: URLSearchParams) {
  const limit = Math.min(200, Math.max(1, Number(sp.get("limit")) || 50));
  const filter: Record<string, unknown> = { userId: session.id, type: /^attendance/ };
  if (sp.get("unread") === "1") filter.read = false;
  const [items, unreadCount] = await Promise.all([
    Notification.find(filter).sort({ createdAt: -1 }).limit(limit).lean(),
    Notification.countDocuments({ userId: session.id, type: /^attendance/, read: false }),
  ]);
  return {
    unreadCount,
    items: items.map((n: any) => ({
      id: String(n._id),
      title: n.title,
      body: n.body,
      type: n.type,
      link: n.link ?? null,
      read: !!n.read,
      createdAt: iso(n.createdAt),
    })),
  };
}

const serializePolicyDoc = (d: any) => ({
  id: String(d._id),
  name: d.name,
  scopeType: d.scopeType,
  scopeId: d.scopeId ?? null,
  active: d.active !== false,
  shiftStart: d.shiftStart ?? null,
  shiftEnd: d.shiftEnd ?? null,
  checkInOpensMinutesBefore: d.checkInOpensMinutesBefore ?? null,
  graceMinutes: d.graceMinutes ?? null,
  lateThresholdMinutes: d.lateThresholdMinutes ?? null,
  minDurationMinutes: d.minDurationMinutes ?? null,
  earliestCheckout: d.earliestCheckout ?? null,
  earlyCheckoutRule: d.earlyCheckoutRule ?? null,
  maxDurationMinutes: d.maxDurationMinutes ?? null,
  checkoutDeadline: d.checkoutDeadline ?? null,
  missingCheckoutPolicy: d.missingCheckoutPolicy ?? null,
  multipleSessions: d.multipleSessions ?? null,
  overtimeEnabled: d.overtimeEnabled ?? null,
  overtimeThresholdMinutes: d.overtimeThresholdMinutes ?? null,
  holidayHandling: d.holidayHandling ?? null,
  weeklyOffHandling: d.weeklyOffHandling ?? null,
  weeklyOffDays: d.weeklyOffDays ?? null,
  timezone: d.timezone ?? null,
  createdAt: iso(d.createdAt),
  updatedAt: iso(d.updatedAt),
});

const serializeHoliday = (h: any, ctx: Context) => ({
  id: String(h._id),
  date: keyOf(h.date),
  name: h.name,
  type: h.type,
  campusId: h.campusId ? String(h.campusId) : null,
  campusName: h.campusId ? ctx.options.campuses.find((c) => c.id === String(h.campusId))?.name ?? null : null,
  bootcampId: h.bootcampId ? String(h.bootcampId) : null,
  batchId: h.batchId ? String(h.batchId) : null,
  batchName: h.batchId ? ctx.options.batches.find((b) => b.id === String(h.batchId))?.name ?? null : null,
  createdAt: iso(h.createdAt),
});

const serializeLeave = (l: any, ctx: Context) => {
  const person = ctx.byId.get(String(l.userId));
  return {
    id: String(l._id),
    user: person ? personView(person) : { id: String(l.userId), name: "User", role: null },
    from: keyOf(l.fromDate),
    to: keyOf(l.toDate),
    category: l.category,
    status: l.status,
    reason: l.reason ?? null,
    reviewedBy: l.reviewedBy ? String(l.reviewedBy) : null,
    reviewedAt: iso(l.reviewedAt),
    reviewNote: l.reviewNote ?? null,
    createdAt: iso(l.createdAt),
  };
};

const serializeException = (e: any, ctx: Context) => {
  const person = ctx.byId.get(String(e.userId));
  return {
    id: String(e._id),
    user: person ? personView(person) : { id: String(e.userId), name: "User", role: null },
    date: keyOf(e.date),
    kind: e.kind,
    status: e.status,
    detail: e.detail ?? null,
    attendanceId: e.attendanceId ? String(e.attendanceId) : null,
    notes: (e.notes ?? []).map((n: any) => ({ by: n.by ? String(n.by) : null, note: n.note, at: iso(n.at) })),
    history: (e.history ?? []).map((h: any) => ({
      action: h.action,
      by: h.by ? String(h.by) : null,
      detail: h.detail ?? null,
      at: iso(h.at),
    })),
    createdAt: iso(e.createdAt),
    updatedAt: iso(e.updatedAt),
  };
};

async function sectionLists(ctx: Context, section: Section, sp: URLSearchParams) {
  const all = sp.get("scope") === "all";
  if (section === "devices") {
    const devices = await ScannerDevice.find().sort({ createdAt: -1 }).limit(200).lean();
    return {
      items: devices.map((d: any) => ({
        id: String(d._id),
        name: d.name,
        campusId: d.campusId ? String(d.campusId) : null,
        campusName: d.campusId ? ctx.options.campuses.find((c) => c.id === String(d.campusId))?.name ?? null : null,
        kind: d.kind,
        status: d.status,
        lastActivityAt: iso(d.lastActivityAt),
        revokedAt: iso(d.revokedAt),
        createdAt: iso(d.createdAt),
      })),
      options: ctx.options,
    };
  }
  if (section === "holidays") {
    const filter = all ? {} : { date: { $gte: ctx.range.fromDate, $lte: ctx.range.toDate } };
    const holidays = await AttendanceHoliday.find(filter).sort({ date: 1 }).limit(500).lean();
    return { items: holidays.map((h: any) => serializeHoliday(h, ctx)), options: ctx.options };
  }
  if (section === "policies") {
    const docs = await AttendancePolicyDoc.find().sort({ scopeType: 1, updatedAt: -1 }).limit(500).lean();
    return { items: docs.map(serializePolicyDoc), orgPolicy: ctx.orgPolicy, options: ctx.options };
  }
  if (section === "leaves") {
    const filter: Record<string, unknown> = { userId: { $in: ctx.people.map((p) => p.id) } };
    if (!all) {
      filter.fromDate = { $lte: ctx.range.toDate };
      filter.toDate = { $gte: ctx.range.fromDate };
    }
    if (sp.get("status")) filter.status = sp.get("status");
    const leaves = await AttendanceLeave.find(filter).sort({ createdAt: -1 }).limit(500).lean();
    return { items: leaves.map((l: any) => serializeLeave(l, ctx)) };
  }
  // exceptions (includes pending leaves so HR has one review queue)
  const filter: Record<string, unknown> = {};
  if (!all) filter.date = { $gte: ctx.range.fromDate, $lte: ctx.range.toDate };
  if (sp.get("status")) filter.status = sp.get("status");
  const [exceptions, pendingLeaves] = await Promise.all([
    AttendanceException.find(filter).sort({ createdAt: -1 }).limit(500).lean(),
    AttendanceLeave.find({ status: "pending" }).sort({ createdAt: -1 }).limit(200).lean(),
  ]);
  return {
    items: exceptions.map((e: any) => serializeException(e, ctx)),
    pendingLeaves: pendingLeaves.map((l: any) => serializeLeave(l, ctx)),
  };
}

export async function GET(req: NextRequest) {
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    const canRead = s.role === "hr" || hasPermission(s, "attendance.read") || hasPermission(s, "attendance.mark");
    if (!canRead) return fail("Forbidden", 403);
    const rl = consumeRateLimit(`attendance:enterprise:get:${s.id}`, 240, 60_000);
    if (!rl.allowed) return fail("Too many requests. Please slow down.", 429);

    await connectDB();
    const sp = new URL(req.url).searchParams;
    const section = (sp.get("section") || "overview") as Section;
    if (!SECTIONS.includes(section)) return fail(`Unknown section. Use one of: ${SECTIONS.join(", ")}`, 400);

    const ctx = await loadContext(sp);
    let data: Record<string, unknown>;
    switch (section) {
      case "overview":
        data = await sectionOverview(ctx);
        break;
      case "live":
        data = await sectionLive(ctx, sp);
        break;
      case "history":
        data = await sectionHistory(ctx, sp);
        break;
      case "analytics":
        data = await sectionAnalytics(ctx);
        break;
      case "security":
        data = await sectionSecurity(ctx, sp);
        break;
      case "notifications":
        data = await sectionNotifications(s, sp);
        break;
      default:
        data = await sectionLists(ctx, section, sp);
    }
    return ok({
      section,
      range: { preset: ctx.range.preset, from: ctx.range.fromKey, to: ctx.range.toKey },
      timezone: ctx.tz,
      generatedAt: ctx.now.toISOString(),
      ...data,
    });
  } catch (e) {
    return handleApiError(e);
  }
}

/* ---------------- POST actions (HR only) ---------------- */

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:MM");
const policyFieldsSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  active: z.boolean().optional(),
  shiftStart: hhmm.optional(),
  shiftEnd: hhmm.optional(),
  checkInOpensMinutesBefore: z.number().int().min(0).max(720).optional(),
  graceMinutes: z.number().int().min(0).max(720).optional(),
  lateThresholdMinutes: z.number().int().min(0).max(720).optional(),
  minDurationMinutes: z.number().int().min(0).max(1440).optional(),
  earliestCheckout: hhmm.nullable().optional(),
  earlyCheckoutRule: z.enum(["allow", "flag", "reject"]).optional(),
  maxDurationMinutes: z.number().int().min(0).max(2880).nullable().optional(),
  checkoutDeadline: hhmm.nullable().optional(),
  missingCheckoutPolicy: z.enum(["flag", "absent", "pending_review", "auto_checkout"]).optional(),
  multipleSessions: z.boolean().optional(),
  overtimeEnabled: z.boolean().optional(),
  overtimeThresholdMinutes: z.number().int().min(0).max(2880).nullable().optional(),
  holidayHandling: z.enum(["skip", "require", "optional"]).optional(),
  weeklyOffHandling: z.enum(["skip", "require", "optional"]).optional(),
  weeklyOffDays: z.array(z.number().int().min(0).max(6)).max(7).optional(),
  timezone: z.string().trim().min(1).max(64).optional(),
});

const postSchema = z.discriminatedUnion("action", [
  policyFieldsSchema.extend({
    action: z.literal("createPolicy"),
    name: z.string().trim().min(1).max(120),
    scopeType: z.enum(["org", "campus", "bootcamp", "batch", "role", "user"]),
    scopeId: z.string().trim().min(1).max(64).optional(),
  }),
  policyFieldsSchema.extend({ action: z.literal("updatePolicy"), id: oid }),
  z.object({
    action: z.literal("createHoliday"),
    date: z.string().regex(dateKeyRe),
    name: z.string().trim().min(1).max(160),
    type: z.enum(["holiday", "weekly_off", "special", "closure"]).default("holiday"),
    campusId: oid.optional(),
    bootcampId: oid.optional(),
    batchId: oid.optional(),
  }),
  z.object({ action: z.literal("deleteHoliday"), id: oid }),
  z.object({
    action: z.literal("createLeave"),
    userId: oid,
    from: z.string().regex(dateKeyRe),
    to: z.string().regex(dateKeyRe),
    category: z.string().trim().min(1).max(60).default("general"),
    reason: z.string().trim().max(1000).optional(),
    status: z.enum(["approved", "pending", "rejected"]).default("pending"),
  }),
  z.object({
    action: z.literal("reviewLeave"),
    id: oid,
    status: z.enum(["approved", "rejected"]),
    reviewNote: z.string().trim().max(1000).optional(),
  }),
  z.object({
    action: z.literal("createDevice"),
    name: z.string().trim().min(1).max(120),
    campusId: oid.optional(),
    kind: z.enum(["display", "scanner"]).default("display"),
  }),
  z.object({ action: z.literal("revokeDevice"), id: oid }),
  z.object({
    action: z.literal("createException"),
    userId: oid,
    date: z.string().regex(dateKeyRe),
    kind: z.string().trim().min(1).max(60),
    detail: z.string().trim().max(2000).optional(),
    attendanceId: oid.optional(),
  }),
  z.object({
    action: z.literal("updateException"),
    id: oid,
    status: z.enum(["open", "reviewing", "resolved", "rejected", "clarification"]).optional(),
    note: z.string().trim().min(1).max(2000).optional(),
  }),
  z.object({
    action: z.literal("markNotificationRead"),
    id: oid.optional(),
    all: z.boolean().optional(),
  }),
]);

export async function POST(req: NextRequest) {
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    if (s.role !== "hr") return fail("Only HR can change enterprise attendance settings.", 403);
    const ip = clientIp(req);
    const rl = consumeRateLimit(`attendance:enterprise:post:${s.id}:${ip}`, 120, 60_000);
    if (!rl.allowed) return fail("Too many requests. Please slow down.", 429);

    const parsed = postSchema.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) {
      return fail(parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") || "Invalid request.", 400);
    }
    const d = parsed.data;
    await connectDB();
    const now = new Date();
    const ctxForSerialize = () => loadContext(new URLSearchParams());

    switch (d.action) {
      case "createPolicy": {
        if (d.scopeType !== "org" && !d.scopeId) return fail("scopeId is required for this scope.", 400);
        if (d.scopeType === "role" && !["student", "mentor", "staff", "hr"].includes(d.scopeId!))
          return fail("Role scopeId must be student, mentor, staff or hr.", 400);
        if (["user", "batch", "bootcamp", "campus"].includes(d.scopeType) && !/^[a-f0-9]{24}$/i.test(d.scopeId!))
          return fail("scopeId must be a valid id for this scope.", 400);
        const { action: _a, ...fields } = d;
        void _a;
        const doc = await AttendancePolicyDoc.create({
          ...fields,
          scopeId: d.scopeType === "org" ? undefined : d.scopeId,
          createdBy: s.id,
          updatedBy: s.id,
        });
        await audit(s, "attendance_policy.created", "AttendancePolicyDoc", String(doc._id),
          { scopeType: d.scopeType, scopeId: d.scopeId ?? null, fields: Object.keys(fields) }, ip, { sourceModule: "attendance" });
        return ok({ action: d.action, item: serializePolicyDoc(doc) }, 201);
      }
      case "updatePolicy": {
        const { action: _a, id, ...fields } = d;
        void _a;
        const doc = await AttendancePolicyDoc.findById(id);
        if (!doc) return fail("Policy not found.", 404);
        for (const [k, v] of Object.entries(fields)) {
          if (v !== undefined) (doc as any)[k] = v;
        }
        doc.updatedBy = s.id as any;
        await doc.save();
        await audit(s, "attendance_policy.updated", "AttendancePolicyDoc", id,
          { scopeType: doc.scopeType, scopeId: doc.scopeId ?? null, fields: Object.keys(fields) }, ip, { sourceModule: "attendance" });
        return ok({ action: d.action, item: serializePolicyDoc(doc) });
      }
      case "createHoliday": {
        const doc = await AttendanceHoliday.create({
          date: dayDate(d.date), name: d.name, type: d.type,
          campusId: d.campusId, bootcampId: d.bootcampId, batchId: d.batchId, createdBy: s.id,
        });
        await audit(s, "attendance_holiday.created", "AttendanceHoliday", String(doc._id),
          { date: d.date, type: d.type, campusId: d.campusId ?? null, batchId: d.batchId ?? null }, ip, { sourceModule: "attendance" });
        return ok({ action: d.action, item: serializeHoliday(doc, await ctxForSerialize()) }, 201);
      }
      case "deleteHoliday": {
        const doc = await AttendanceHoliday.findByIdAndDelete(d.id);
        if (!doc) return fail("Holiday not found.", 404);
        await audit(s, "attendance_holiday.deleted", "AttendanceHoliday", d.id,
          { date: keyOf(doc.date), name: doc.name }, ip, { sourceModule: "attendance" });
        return ok({ action: d.action, deletedId: d.id });
      }
      case "createLeave": {
        if (d.from > d.to) return fail("Leave start date must be on or before the end date.", 400);
        const user = await User.findById(d.userId).select("_id").lean();
        if (!user) return fail("User not found.", 404);
        const doc = await AttendanceLeave.create({
          userId: d.userId, fromDate: dayDate(d.from), toDate: dayDate(d.to),
          category: d.category, reason: d.reason, status: d.status,
          ...(d.status !== "pending" ? { reviewedBy: s.id, reviewedAt: now } : {}),
        });
        await audit(s, "attendance_leave.created", "AttendanceLeave", String(doc._id),
          { userId: d.userId, from: d.from, to: d.to, status: d.status }, ip, { sourceModule: "attendance" });
        return ok({ action: d.action, item: serializeLeave(doc, await ctxForSerialize()) }, 201);
      }
      case "reviewLeave": {
        const doc = await AttendanceLeave.findById(d.id);
        if (!doc) return fail("Leave request not found.", 404);
        doc.status = d.status;
        doc.reviewedBy = s.id as any;
        doc.reviewedAt = now;
        if (d.reviewNote) doc.reviewNote = d.reviewNote;
        await doc.save();
        await audit(s, "attendance_leave.reviewed", "AttendanceLeave", d.id,
          { userId: String(doc.userId), status: d.status }, ip, { sourceModule: "attendance" });
        await Notification.create({
          userId: doc.userId,
          title: `Leave ${d.status}`,
          body: `Your leave ${keyOf(doc.fromDate)} to ${keyOf(doc.toDate)} was ${d.status}.${d.reviewNote ? ` Note: ${d.reviewNote}` : ""}`,
          type: "attendance_leave",
          link: "/student/attendance",
        }).catch(() => {});
        return ok({ action: d.action, item: serializeLeave(doc, await ctxForSerialize()) });
      }
      case "createDevice": {
        const doc = await ScannerDevice.create({
          name: d.name, campusId: d.campusId, kind: d.kind, status: "active", createdBy: s.id,
        });
        await audit(s, "attendance_device.created", "ScannerDevice", String(doc._id),
          { kind: d.kind, campusId: d.campusId ?? null }, ip, { sourceModule: "attendance" });
        return ok({
          action: d.action,
          item: {
            id: String(doc._id), name: doc.name, campusId: doc.campusId ? String(doc.campusId) : null,
            kind: doc.kind, status: doc.status, lastActivityAt: null, createdAt: iso(doc.createdAt),
          },
        }, 201);
      }
      case "revokeDevice": {
        const doc = await ScannerDevice.findById(d.id);
        if (!doc) return fail("Device not found.", 404);
        doc.status = "revoked";
        doc.revokedBy = s.id as any;
        doc.revokedAt = now;
        await doc.save();
        await audit(s, "attendance_device.revoked", "ScannerDevice", d.id, { name: doc.name }, ip, { sourceModule: "attendance" });
        return ok({
          action: d.action,
          item: {
            id: String(doc._id), name: doc.name, campusId: doc.campusId ? String(doc.campusId) : null,
            kind: doc.kind, status: doc.status, lastActivityAt: iso(doc.lastActivityAt), revokedAt: iso(doc.revokedAt),
          },
        });
      }
      case "createException": {
        const user = await User.findById(d.userId).select("_id").lean();
        if (!user) return fail("User not found.", 404);
        const doc = await AttendanceException.create({
          userId: d.userId, date: dayDate(d.date), kind: d.kind, detail: d.detail,
          attendanceId: d.attendanceId, status: "open", createdBy: s.id,
          history: [{ action: "created", by: s.id, at: now }],
        });
        await audit(s, "attendance_exception.created", "AttendanceException", String(doc._id),
          { userId: d.userId, date: d.date, kind: d.kind }, ip, { sourceModule: "attendance" });
        return ok({ action: d.action, item: serializeException(doc, await ctxForSerialize()) }, 201);
      }
      case "updateException": {
        if (!d.status && !d.note) return fail("Provide a status and/or a note.", 400);
        const doc = await AttendanceException.findById(d.id);
        if (!doc) return fail("Exception not found.", 404);
        if (d.status && d.status !== doc.status) {
          doc.history.push({ action: `status:${doc.status}->${d.status}`, by: s.id as any, at: now });
          doc.status = d.status;
        }
        if (d.note) {
          doc.notes.push({ by: s.id as any, note: d.note, at: now });
          doc.history.push({ action: "note_added", by: s.id as any, at: now });
        }
        await doc.save();
        await audit(s, "attendance_exception.updated", "AttendanceException", d.id,
          { userId: String(doc.userId), status: doc.status, noteAdded: !!d.note }, ip, { sourceModule: "attendance" });
        return ok({ action: d.action, item: serializeException(doc, await ctxForSerialize()) });
      }
      case "markNotificationRead": {
        if (d.all) {
          const res = await Notification.updateMany(
            { userId: s.id, type: /^attendance/, read: false },
            { $set: { read: true } }
          );
          return ok({ action: d.action, updated: res.modifiedCount });
        }
        if (!d.id) return fail("Provide a notification id or all: true.", 400);
        const doc = await Notification.findOneAndUpdate(
          { _id: d.id, userId: s.id },
          { $set: { read: true } },
          { returnDocument: "after" }
        );
        if (!doc) return fail("Notification not found.", 404);
        return ok({ action: d.action, item: { id: String(doc._id), read: true } });
      }
    }
  } catch (e) {
    return handleApiError(e);
  }
}
