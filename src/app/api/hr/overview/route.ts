import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { fail, ok, handleApiError } from "@/lib/api";
import { DEFAULT_TZ } from "@/lib/attendance";
import { User } from "@/lib/models/User";
import { Bootcamp, Batch, Enrollment } from "@/lib/models/Academic";
import { Application } from "@/lib/models/Admissions";
import { Attendance } from "@/lib/models/Attendance";
import { Assignment } from "@/lib/models/Assignments";
import { Certificate } from "@/lib/models/ProjectsCertificates";
import { Quiz } from "@/lib/models/Quizzes";
import { AuditLog, SecurityEvent } from "@/lib/models/AuditLog";
import { Session } from "@/lib/models/Session";
import { AttendanceSettings } from "@/lib/models/AttendancePolicy";
import {
  PENDING_APPLICATION_STATUSES,
  addStatus,
  attendanceTotals,
  buildAttention,
  buildTrend,
  capacityUtilization,
  cloudStorageStatus,
  emailStatus,
  emptyStatusCounts,
  hrefForTarget,
  humanizeAction,
  overviewQuerySchema,
  resolveRange,
  type StatusCounts,
} from "@/lib/hr-overview";

/**
 * HR Overview data. HR-only. Every number is computed from real records —
 * aggregations/counts only, no per-row queries.
 *
 * Attendance population: active students (same rule as /api/stats and the
 * attendance command center). Half-day counts as present, excused as leave.
 * Absent = explicit absent rows + active students with no outcome row on an
 * elapsed day. recentCheckIns is the one exception: latest check-ins across
 * all roles (each row carries its role).
 * "Active bootcamps" = status "published" (the Bootcamp enum has no active).
 */
export async function GET(req: NextRequest) {
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    if (s.role !== "hr") return fail("Forbidden", 403);

    const sp = new URL(req.url).searchParams;
    const parsed = overviewQuerySchema.safeParse({
      range: sp.get("range") ?? undefined,
      from: sp.get("from") ?? undefined,
      to: sp.get("to") ?? undefined,
    });
    if (!parsed.success) return fail(parsed.error.issues[0]?.message || "Invalid query", 400);

    await connectDB();
    const now = new Date();

    // Policy timezone (read-only; never create the settings doc from here).
    const settings = await AttendanceSettings.findOne({ key: "default" }).select("timezone").lean();
    let tz = (settings as any)?.timezone || DEFAULT_TZ;
    try {
      new Intl.DateTimeFormat("en-GB", { timeZone: tz });
    } catch {
      tz = DEFAULT_TZ;
    }
    const resolved = resolveRange(parsed.data, now, tz);
    const todayStart = new Date(`${resolved.todayKey}T00:00:00.000Z`);
    const since30d = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

    // Attendance rows joined to active students only.
    const activeStudentJoin = [
      { $lookup: { from: "users", localField: "studentId", foreignField: "_id", as: "_user" } },
      { $unwind: "$_user" },
      { $match: { "_user.role": "student", "_user.status": "active", "_user.deletedAt": null } },
    ];

    const [
      userAgg,
      newRegistrations30d,
      unverifiedUsers,
      recentRegistrations,
      attendanceAgg,
      byBootcampAgg,
      rosterAgg,
      recentCheckInRows,
      bootcampRows,
      totalBootcamps,
      activeBootcamps,
      batchAgg,
      upcomingBatches,
      enrollmentAgg,
      pendingApplications,
      assignmentsPublished,
      quizCount,
      certificatesIssued,
      activeSessions,
      auditRows,
      securityRows,
      studentsWithoutEnrollment,
      batchesMissingCampus,
      batchesOverCapacity,
    ] = await Promise.all([
      User.aggregate([
        { $match: { deletedAt: null } },
        { $group: { _id: { role: "$role", status: "$status" }, count: { $sum: 1 } } },
      ]),
      User.countDocuments({ deletedAt: null, createdAt: { $gte: since30d } }),
      User.countDocuments({ deletedAt: null, status: { $ne: "deactivated" }, emailVerified: { $ne: true } }),
      User.find({ deletedAt: null })
        .sort({ createdAt: -1 })
        .limit(8)
        .select("name email role status profile.avatarUrl createdAt")
        .lean(),
      // Range rows + today's rows (today may fall outside a custom range).
      Attendance.aggregate([
        {
          $match: {
            $or: [
              { date: { $gte: resolved.start, $lt: resolved.endExclusive } },
              { date: todayStart },
            ],
          },
        },
        ...activeStudentJoin,
        { $group: { _id: { date: "$date", status: "$status" }, count: { $sum: 1 } } },
      ]),
      Attendance.aggregate([
        { $match: { date: { $gte: resolved.start, $lt: resolved.endExclusive } } },
        ...activeStudentJoin,
        { $lookup: { from: "batches", localField: "batchId", foreignField: "_id", as: "_batch" } },
        {
          $group: {
            _id: {
              bootcampId: { $ifNull: [{ $arrayElemAt: ["$_batch.bootcampId", 0] }, "$_user.bootcampId"] },
              status: "$status",
            },
            count: { $sum: 1 },
          },
        },
      ]),
      User.aggregate([
        { $match: { role: "student", status: "active", deletedAt: null } },
        { $group: { _id: "$bootcampId", count: { $sum: 1 } } },
      ]),
      Attendance.find({ checkInAt: { $exists: true, $ne: null } })
        .sort({ checkInAt: -1 })
        .limit(15)
        .select("studentId batchId status checkInAt checkOutAt")
        .populate("studentId", "name role bootcampId batchId deletedAt")
        .populate("batchId", "name bootcampId")
        .lean(),
      Bootcamp.find().sort({ createdAt: -1 }).limit(100).select("name description status").lean(),
      Bootcamp.countDocuments(),
      Bootcamp.countDocuments({ status: "published" }),
      Batch.aggregate([
        {
          $group: {
            _id: "$bootcampId",
            batchCount: { $sum: 1 },
            activeBatches: { $sum: { $cond: [{ $eq: ["$status", "active"] }, 1, 0] } },
            capacity: { $sum: { $ifNull: ["$capacity", 0] } },
            capacityBatches: { $sum: { $cond: [{ $gt: ["$capacity", 0] }, 1, 0] } },
            activeCapacity: {
              $sum: { $cond: [{ $eq: ["$status", "active"] }, { $ifNull: ["$capacity", 0] }, 0] },
            },
            activeCapacityBatches: {
              $sum: {
                $cond: [{ $and: [{ $eq: ["$status", "active"] }, { $gt: ["$capacity", 0] }] }, 1, 0],
              },
            },
          },
        },
      ]),
      Batch.find({ status: { $in: ["planned", "active"] }, startDate: { $gte: todayStart } })
        .sort({ startDate: 1 })
        .limit(200)
        .select("bootcampId startDate")
        .lean(),
      Enrollment.aggregate([
        {
          $facet: {
            byStatus: [{ $group: { _id: "$status", count: { $sum: 1 } } }],
            activeByBootcamp: [
              { $match: { status: "active" } },
              { $lookup: { from: "batches", localField: "batchId", foreignField: "_id", as: "_batch" } },
              { $group: { _id: { $arrayElemAt: ["$_batch.bootcampId", 0] }, count: { $sum: 1 } } },
            ],
            activeInActiveBatches: [
              { $match: { status: "active" } },
              { $lookup: { from: "batches", localField: "batchId", foreignField: "_id", as: "_batch" } },
              { $match: { "_batch.status": "active" } },
              { $count: "count" },
            ],
          },
        },
      ]),
      Application.countDocuments({ status: { $in: [...PENDING_APPLICATION_STATUSES] } }),
      Assignment.countDocuments({ status: "published" }),
      Quiz.countDocuments(),
      Certificate.countDocuments({ revoked: { $ne: true } }),
      Session.countDocuments({ revoked: false, expiresAt: { $gt: now } }),
      AuditLog.find().sort({ createdAt: -1 }).limit(12).select("actorId actorRole action targetType createdAt").lean(),
      SecurityEvent.find().sort({ createdAt: -1 }).limit(5).select("type createdAt").lean(),
      User.aggregate([
        { $match: { role: "student", status: "active", deletedAt: null } },
        {
          $lookup: {
            from: "enrollments",
            let: { sid: "$_id" },
            pipeline: [
              { $match: { $expr: { $and: [{ $eq: ["$studentId", "$$sid"] }, { $eq: ["$status", "active"] }] } } },
              { $limit: 1 },
            ],
            as: "_enrollments",
          },
        },
        { $match: { _enrollments: { $size: 0 } } },
        { $count: "count" },
      ]),
      Batch.countDocuments({
        status: "active",
        $or: [{ campusId: null }, { bootcampId: null }],
      }),
      Enrollment.aggregate([
        { $match: { status: "active" } },
        { $group: { _id: "$batchId", enrolled: { $sum: 1 } } },
        { $lookup: { from: "batches", localField: "_id", foreignField: "_id", as: "_batch" } },
        { $unwind: "$_batch" },
        { $match: { "_batch.capacity": { $gt: 0 }, $expr: { $gt: ["$enrolled", "$_batch.capacity"] } } },
        { $count: "count" },
      ]),
    ]);

    /* ---- People ---- */
    const byRoleStatus = new Map<string, number>();
    for (const row of userAgg as any[]) byRoleStatus.set(`${row._id.role}:${row._id.status}`, row.count);
    const sumWhere = (fn: (role: string, status: string) => boolean) => {
      let total = 0;
      for (const [key, count] of byRoleStatus) {
        const [role, status] = key.split(":");
        if (fn(role, status)) total += count;
      }
      return total;
    };
    const totalStudents = sumWhere((r, st) => r === "student" && st !== "deactivated");
    const activeStudents = byRoleStatus.get("student:active") || 0;
    const totalStaff = sumWhere((r, st) => r === "staff" && st !== "deactivated");
    const totalMentors = sumWhere((r, st) => r === "mentor" && st !== "deactivated");
    const pendingVerification = sumWhere((_r, st) => st === "pending_verification");
    const suspended = sumWhere((_r, st) => st === "suspended");
    const deactivated = sumWhere((_r, st) => st === "deactivated");

    /* ---- Attendance ---- */
    const countsByDay = new Map<string, StatusCounts>();
    const rangeCounts = emptyStatusCounts();
    const todayCounts = emptyStatusCounts();
    for (const row of attendanceAgg as any[]) {
      const key = new Date(row._id.date).toISOString().slice(0, 10);
      if (key >= resolved.fromKey && key <= resolved.toKey) {
        if (!countsByDay.has(key)) countsByDay.set(key, emptyStatusCounts());
        addStatus(countsByDay.get(key)!, row._id.status, row.count);
        addStatus(rangeCounts, row._id.status, row.count);
      }
      if (key === resolved.todayKey) addStatus(todayCounts, row._id.status, row.count);
    }
    const rangeTotals = attendanceTotals(rangeCounts, activeStudents, resolved.elapsedDayKeys.length);
    const todayTotals = attendanceTotals(todayCounts, activeStudents, 1);
    const trend = buildTrend(resolved, countsByDay, activeStudents);

    const bootcampName = new Map<string, string>();
    for (const b of bootcampRows as any[]) bootcampName.set(String(b._id), b.name);
    const rosterByBootcamp = new Map<string, number>();
    for (const row of rosterAgg as any[]) {
      if (row._id) rosterByBootcamp.set(String(row._id), row.count);
    }
    const countsByBootcamp = new Map<string, StatusCounts>();
    for (const row of byBootcampAgg as any[]) {
      if (!row._id.bootcampId) continue;
      const id = String(row._id.bootcampId);
      if (!countsByBootcamp.has(id)) countsByBootcamp.set(id, emptyStatusCounts());
      addStatus(countsByBootcamp.get(id)!, row._id.status, row.count);
    }
    const byBootcamp = [...countsByBootcamp.entries()]
      .map(([id, counts]) => {
        const t = attendanceTotals(counts, rosterByBootcamp.get(id) || 0, resolved.elapsedDayKeys.length);
        return {
          name: bootcampName.get(id) || "Unknown bootcamp",
          present: t.present,
          absent: t.absent,
          late: t.late,
          rate: t.rate,
        };
      })
      .sort((a, b) => b.present + b.late - (a.present + a.late));

    const recentCheckIns = (recentCheckInRows as any[])
      .filter((r) => r.studentId && !r.studentId.deletedAt)
      .slice(0, 10)
      .map((r) => {
        const batch = r.batchId && typeof r.batchId === "object" ? r.batchId : null;
        const bootcampId = batch?.bootcampId || r.studentId.bootcampId;
        return {
          id: String(r._id),
          name: r.studentId.name || "Unknown",
          role: r.studentId.role || "student",
          bootcamp: bootcampId ? bootcampName.get(String(bootcampId)) || null : null,
          batch: batch?.name || null,
          checkInAt: r.checkInAt ? new Date(r.checkInAt).toISOString() : null,
          checkOutAt: r.checkOutAt ? new Date(r.checkOutAt).toISOString() : null,
          status: r.status,
        };
      });

    /* ---- Academic ---- */
    const batchByBootcamp = new Map<string, any>();
    let totalBatches = 0;
    let activeBatches = 0;
    let activeCapacity = 0;
    let activeCapacityBatches = 0;
    for (const row of batchAgg as any[]) {
      if (row._id) batchByBootcamp.set(String(row._id), row);
      totalBatches += row.batchCount;
      activeBatches += row.activeBatches;
      activeCapacity += row.activeCapacity;
      activeCapacityBatches += row.activeCapacityBatches;
    }
    const nextDateByBootcamp = new Map<string, string>();
    for (const b of upcomingBatches as any[]) {
      const id = String(b.bootcampId);
      if (!nextDateByBootcamp.has(id) && b.startDate)
        nextDateByBootcamp.set(id, new Date(b.startDate).toISOString());
    }
    const facet = (enrollmentAgg as any[])[0] || {};
    const enrollmentByStatus = new Map<string, number>(
      (facet.byStatus || []).map((r: any) => [r._id, r.count])
    );
    const totalEnrollments = [...enrollmentByStatus.values()].reduce((a, b) => a + b, 0);
    const activeEnrollments = enrollmentByStatus.get("active") || 0;
    const enrolledByBootcamp = new Map<string, number>();
    for (const row of facet.activeByBootcamp || []) {
      if (row._id) enrolledByBootcamp.set(String(row._id), row.count);
    }
    const activeInActiveBatches = facet.activeInActiveBatches?.[0]?.count || 0;
    const capacity = activeCapacityBatches > 0 ? activeCapacity : null;

    const bootcamps = (bootcampRows as any[]).map((b) => {
      const id = String(b._id);
      const agg = batchByBootcamp.get(id);
      return {
        id,
        name: b.name,
        description: b.description || null,
        status: b.status,
        activeBatches: agg?.activeBatches || 0,
        batchCount: agg?.batchCount || 0,
        enrolled: enrolledByBootcamp.get(id) || 0,
        capacity: agg && agg.capacityBatches > 0 ? agg.capacity : null,
        nextDate: nextDateByBootcamp.get(id) || null,
      };
    });

    /* ---- Activity (actor names in one lookup) ---- */
    const actorIds = [...new Set((auditRows as any[]).map((r) => r.actorId).filter(Boolean).map(String))];
    const actors = actorIds.length
      ? await User.find({ _id: { $in: actorIds } }).select("name").lean()
      : [];
    const actorName = new Map((actors as any[]).map((u) => [String(u._id), u.name]));
    const activity = (auditRows as any[]).map((r) => ({
      id: String(r._id),
      type: r.action,
      description: humanizeAction(r.action),
      actor: (r.actorId && actorName.get(String(r.actorId))) || r.actorRole || "System",
      createdAt: new Date(r.createdAt).toISOString(),
      href: hrefForTarget(r.targetType, r.action),
    }));

    const attention = buildAttention(
      {
        pendingApplications,
        unverifiedUsers,
        activeStudentsWithoutEnrollment: (studentsWithoutEnrollment as any[])[0]?.count || 0,
        activeBatchesMissingCampusOrBootcamp: batchesMissingCampus,
        batchesOverCapacity: (batchesOverCapacity as any[])[0]?.count || 0,
        lateToday: todayTotals.late,
      },
      now
    );

    return ok({
      generatedAt: now.toISOString(),
      timezone: tz,
      hr: { name: s.name, email: s.email, role: s.role },
      kpis: {
        totalStudents,
        activeStudents,
        totalStaff,
        totalMentors,
        presentToday: todayTotals.present,
        absentToday: todayTotals.absent,
        lateToday: todayTotals.late,
        pendingApplications,
        activeBootcamps,
        activeBatches,
        assignmentsPublished,
        certificatesIssued,
      },
      attendance: {
        range: resolved.range,
        present: rangeTotals.present,
        absent: rangeTotals.absent,
        late: rangeTotals.late,
        leave: rangeTotals.leave,
        rate: rangeTotals.rate,
        trend,
        byBootcamp,
        recentCheckIns,
      },
      people: {
        totalStudents,
        activeStudents,
        newRegistrations30d,
        pendingVerification,
        suspended,
        deactivated,
        staff: totalStaff,
        mentors: totalMentors,
        recentRegistrations: (recentRegistrations as any[]).map((u) => ({
          id: String(u._id),
          name: u.name,
          email: u.email,
          role: u.role,
          status: u.status,
          avatarUrl: u.profile?.avatarUrl || null,
          createdAt: new Date(u.createdAt).toISOString(),
        })),
      },
      academic: {
        totalBootcamps,
        activeBootcamps,
        totalBatches,
        activeBatches,
        totalEnrollments,
        activeEnrollments,
        capacity,
        capacityUtilization: capacityUtilization(activeInActiveBatches, capacity),
        assignmentsPublished,
        quizCount,
        certificatesIssued,
        bootcamps,
      },
      activity,
      attention,
      system: {
        database: "operational" as const,
        email: emailStatus(process.env),
        cloudStorage: cloudStorageStatus(process.env),
        backgroundJobs: "unknown" as const,
        recentSecurityEvents: (securityRows as any[]).map((r) => ({
          id: String(r._id),
          description: humanizeAction(r.type),
          createdAt: new Date(r.createdAt).toISOString(),
        })),
        activeSessions,
      },
    });
  } catch (e) {
    return handleApiError(e);
  }
}
