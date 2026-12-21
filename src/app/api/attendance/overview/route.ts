import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { Attendance } from "@/lib/models/Attendance";
import { User } from "@/lib/models/User";
import { Batch, Enrollment, Bootcamp } from "@/lib/models/Academic";
import { getSession } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/permissions";
import { fail, ok, handleApiError } from "@/lib/api";
import { dayStartInTz, tzDateKey } from "@/lib/attendance";
import { getPolicy } from "@/lib/attendance-server";
import { AttendanceCorrection } from "@/lib/models/AttendancePolicy";

function addDaysKey(key: string, delta: number) {
  const d = new Date(`${key}T12:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

/** Attendance command center analytics. Every number is computed from database records. */
export async function GET(req: NextRequest) {
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    const canRead = s.role === "hr" || hasPermission(s, "attendance.read") || hasPermission(s, "attendance.mark");
    if (!canRead) return fail("Forbidden", 403);

    await connectDB();
    const { policy } = await getPolicy();
    const tz = policy.timezone;
    const url = new URL(req.url);
    const sp = url.searchParams;
    const todayKey = tzDateKey(new Date(), tz);
    const dateKey = sp.get("date") && /^\d{4}-\d{2}-\d{2}$/.test(sp.get("date")!) ? sp.get("date")! : todayKey;
    const toKey = sp.get("to") && /^\d{4}-\d{2}-\d{2}$/.test(sp.get("to")!) ? sp.get("to")! : dateKey;
    let fromKey = sp.get("from") && /^\d{4}-\d{2}-\d{2}$/.test(sp.get("from")!) ? sp.get("from")! : addDaysKey(toKey, -13);
    if (fromKey > toKey) fromKey = addDaysKey(toKey, -13);
    const role = sp.get("role") || "student";
    const batchId = sp.get("batchId") || "";
    const bootcampId = sp.get("bootcampId") || "";
    const campusId = sp.get("campusId") || "";
    const monthKey = dateKey.slice(0, 7);

    const userFilter: Record<string, any> = { status: "active", deletedAt: { $exists: false } };
    if (role !== "all") userFilter.role = role;
    if (campusId) userFilter.campusId = campusId;
    if (bootcampId) userFilter.bootcampId = bootcampId;

    let activeUsers = await User.find(userFilter).select("_id name email role batchId").lean();
    if (batchId) {
      const ids = new Set<string>(activeUsers.filter((u: any) => String(u.batchId || "") === batchId).map((u: any) => String(u._id)));
      const enrollments = await Enrollment.find({ batchId, status: "active" }).select("studentId").lean();
      enrollments.forEach((e: any) => ids.add(String(e.studentId)));
      activeUsers = activeUsers.filter((u: any) => ids.has(String(u._id)));
    }
    const userIds = activeUsers.map((u: any) => u._id);

    const fromDate = dayStartInTz(new Date(`${fromKey}T12:00:00Z`), tz);
    const toDate = dayStartInTz(new Date(`${toKey}T12:00:00Z`), tz);
    const monthStart = dayStartInTz(new Date(`${monthKey}-01T12:00:00Z`), tz);
    const monthEnd = dayStartInTz(new Date(`${addDaysKey(`${monthKey}-01`, 32).slice(0, 7)}-01T12:00:00Z`), tz);

    const baseFilter: Record<string, any> = { studentId: { $in: userIds } };
    const [rangeRecords, monthRecords, batches, bootcamps] = await Promise.all([
      Attendance.find({ ...baseFilter, date: { $gte: fromDate, $lte: toDate } })
        .populate("studentId", "name email role")
        .populate("batchId", "name code")
        .lean(),
      Attendance.find({ ...baseFilter, date: { $gte: monthStart, $lt: monthEnd } }).select("date status checkInAt").lean(),
      Batch.find().select("name code bootcampId").sort({ name: 1 }).limit(200).lean(),
      Bootcamp.find().select("name").sort({ name: 1 }).limit(100).lean(),
    ]);

    const countStatus = (recs: any[]) => {
      const c = { present: 0, late: 0, absent: 0, leave: 0, halfDay: 0, pending: 0, holiday: 0, excused: 0 };
      recs.forEach((r: any) => {
        if (r.status === "present") c.present++;
        else if (r.status === "late") c.late++;
        else if (r.status === "leave") c.leave++;
        else if (r.status === "half_day") c.halfDay++;
        else if (r.status === "pending") c.pending++;
        else if (r.status === "holiday") c.holiday++;
        else if (r.status === "excused") c.excused++;
        else if (r.status === "absent") c.absent++;
      });
      return c;
    };

    const dayKeyOf = (d: any) => new Date(d).toISOString().slice(0, 10);
    const byDay = new Map<string, any[]>();
    rangeRecords.forEach((r: any) => {
      const k = dayKeyOf(r.date);
      if (!byDay.has(k)) byDay.set(k, []);
      byDay.get(k)!.push(r);
    });

    const activeTotal = activeUsers.length;
    const dayKpi = (key: string) => {
      const recs = byDay.get(key) || [];
      const c = countStatus(recs);
      const marked = c.present + c.late + c.leave + c.halfDay + c.excused + c.absent;
      const absent = c.absent + Math.max(0, activeTotal - marked);
      const attended = c.present + c.late + c.halfDay;
      const rate = activeTotal ? Math.round((attended / activeTotal) * 100) : 0;
      const checkedIn = recs.filter((r: any) => r.checkInAt && !r.checkOutAt).length;
      const checkedOut = recs.filter((r: any) => r.checkInAt && r.checkOutAt).length;
      return { present: c.present, late: c.late, absent, leave: c.leave, halfDay: c.halfDay, pending: c.pending, holiday: c.holiday, rate, active: activeTotal, checkedIn, checkedOut, eligible: activeTotal };
    };

    const selectedKpis = { ...dayKpi(dateKey), pendingCorrections: await AttendanceCorrection.countDocuments({ status: "pending" }).catch(() => 0) };

    const trend: any[] = [];
    for (let k = fromKey; k <= toKey; k = addDaysKey(k, 1)) {
      const kpi = dayKpi(k);
      trend.push({ date: k, ...kpi });
      if (trend.length >= 120) break;
    }

    // Calendar for the selected month.
    const calendar: Record<string, { present: number; late: number; leave: number; halfDay: number; absent: number }> = {};
    monthRecords.forEach((r: any) => {
      const k = dayKeyOf(r.date);
      if (!calendar[k]) calendar[k] = { present: 0, late: 0, leave: 0, halfDay: 0, absent: 0 };
      if (r.status === "present") calendar[k].present++;
      else if (r.status === "late") calendar[k].late++;
      else if (r.status === "leave") calendar[k].leave++;
      else if (r.status === "half_day") calendar[k].halfDay++;
      else if (r.status === "absent") calendar[k].absent++;
    });

    // Batch performance from range records grouped by batchId.
    const batchMap = new Map<string, { present: number; late: number; leave: number; halfDay: number; absent: number; total: number }>();
    rangeRecords.forEach((r: any) => {
      const bid = String((r.batchId as any)?._id || r.batchId || "unassigned");
      if (!batchMap.has(bid)) batchMap.set(bid, { present: 0, late: 0, leave: 0, halfDay: 0, absent: 0, total: 0 });
      const b = batchMap.get(bid)!;
      b.total++;
      if (r.status === "present") b.present++;
      else if (r.status === "late") b.late++;
      else if (r.status === "leave") b.leave++;
      else if (r.status === "half_day") b.halfDay++;
      else if (r.status === "absent") b.absent++;
    });
    const performance = Array.from(batchMap.entries()).map(([bid, b]) => {
      const batch = batches.find((x: any) => String(x._id) === bid);
      const attended = b.present + b.late + b.halfDay;
      return {
        batchId: bid,
        name: batch?.name || (bid === "unassigned" ? "Unassigned" : "Batch"),
        code: batch?.code || "",
        ...b,
        rate: b.total ? Math.round((attended / b.total) * 100) : 0,
      };
    }).sort((a, b) => b.total - a.total);

    return ok({
      date: dateKey,
      range: { from: fromKey, to: toKey },
      timezone: tz,
      role,
      kpis: selectedKpis,
      trend,
      calendar,
      month: monthKey,
      performance,
      options: {
        batches: batches.map((b: any) => ({ id: String(b._id), name: b.name, code: b.code, bootcampId: b.bootcampId ? String(b.bootcampId) : "" })),
        bootcamps: bootcamps.map((b: any) => ({ id: String(b._id), name: b.name })),
      },
    });
  } catch (e) {
    return handleApiError(e);
  }
}
