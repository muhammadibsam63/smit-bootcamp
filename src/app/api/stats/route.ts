import { connectDB } from "@/lib/db";
import { User } from "@/lib/models/User";
import { Bootcamp, Batch, Enrollment } from "@/lib/models/Academic";
import { Application } from "@/lib/models/Admissions";
import { Attendance } from "@/lib/models/Attendance";
import { Assignment } from "@/lib/models/Assignments";
import { Certificate, Stipend } from "@/lib/models/ProjectsCertificates";
import { getSession } from "@/lib/auth/session";
import { fail, ok, handleApiError } from "@/lib/api";
export async function GET() {
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    await connectDB();
    const [students, mentors, staff, bootcamps, batches, applications, enrollments, assignments, certificates, stipends] = await Promise.all([
      User.countDocuments({ role: "student", status: { $ne: "deactivated" }, deletedAt: { $eq: null } }), User.countDocuments({ role: "mentor", status: { $ne: "deactivated" }, deletedAt: { $eq: null } }), User.countDocuments({ role: "staff", status: { $ne: "deactivated" }, deletedAt: { $eq: null } }),
      Bootcamp.countDocuments(), Batch.countDocuments(), Application.countDocuments(), Enrollment.countDocuments(), Assignment.countDocuments(), Certificate.countDocuments(), Stipend.countDocuments(),
    ]);
    // Today's attendance counts (Asia/Karachi day)
    let activeStudents = students; let todayPresent = 0, todayLate = 0, todayCheckedOut = 0, todayLeave = 0, todayHalfDay = 0;
    try {
      const { getPolicy } = await import("@/lib/attendance-server");
      const { dayStartInTz } = await import("@/lib/attendance");
      const { policy } = await getPolicy();
      const date = dayStartInTz(new Date(), policy.timezone);
      const activeStudentIds = new Set((await User.find({ role: "student", status: "active", deletedAt: { $eq: null } }).select("_id")).map((u: any) => String(u._id)));
      activeStudents = activeStudentIds.size;
      const todayRecs = (await Attendance.find({ date })).filter((r: any) => activeStudentIds.has(String(r.studentId)));
      todayRecs.forEach((r: any) => {
        if (r.status === "leave") todayLeave++;
        else if (r.status === "half_day") todayHalfDay++;
        else if (r.checkInAt) { if (r.status === "late") todayLate++; else todayPresent++; }
        if (r.checkOutAt) todayCheckedOut++;
      });
    } catch { /* ignore */ }
    const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const att = await Attendance.find({ date: { $gte: since } });
    const present = att.filter((a: any) => a.status === "present" || a.status === "late").length;
    const totalAtt = att.filter((a: any) => ["present","late","absent","half_day"].includes(a.status)).length || 1;
    const apps = await Application.find().select("status");
    const statusDist: Record<string, number> = {};
    apps.forEach((a: any) => { statusDist[a.status] = (statusDist[a.status] || 0) + 1; });
    const enrollmentsList = await Enrollment.find().select("createdAt");
    const monthly: Record<string, number> = {};
    enrollmentsList.forEach((e: any) => { const k = new Date(e.createdAt).toISOString().slice(0, 7); monthly[k] = (monthly[k] || 0) + 1; });
    return ok({ totals: { students, mentors, staff, bootcamps, batches, applications, enrollments, assignments, certificates, stipends }, attendanceRate: Math.round((present / totalAtt) * 100), statusDist, monthlyEnrollments: Object.fromEntries(Object.entries(monthly).sort(([a],[b]) => a.localeCompare(b))), todayAttendance: { present: todayPresent, late: todayLate, checkedOut: todayCheckedOut, onLeave: todayLeave, halfDay: todayHalfDay, totalStudents: activeStudents, absent: Math.max(0, activeStudents - (todayPresent + todayLate + todayLeave + todayHalfDay)) } });
  } catch (e) { return handleApiError(e); }
}