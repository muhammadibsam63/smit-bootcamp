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
    let todayPresent = 0, todayLate = 0, todayCheckedOut = 0, todayLeave = 0, todayHalfDay = 0;
    try {
      const { getPolicy } = await import("@/lib/attendance-server");
      const { dayStartInTz } = await import("@/lib/attendance");
      const { policy } = await getPolicy();
      const date = dayStartInTz(new Date(), policy.timezone);
      const todayRecs = await Attendance.find({ date });
      todayRecs.forEach((r: any) => {
        if (r.status === "leave") todayLeave++;
        else if (r.status === "half_day") todayHalfDay++;
        else if (r.checkInAt) { if (r.status === "late") todayLate++; else todayPresent++; }
        if (r.checkOutAt) todayCheckedOut++;
      });
    } catch { /* ignore */ }
    const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const att = await Attendance.find({ date: { $gte: since } });
    const present = att.filter((a: any) => a.status === "present").length;
    const totalAtt = att.length || 1;
    const apps = await Application.find().select("status");
    const statusDist: Record<string, number> = {};
    apps.forEach((a: any) => { statusDist[a.status] = (statusDist[a.status] || 0) + 1; });
    const enrollmentsList = await Enrollment.find().select("createdAt");
    const monthly: Record<string, number> = {};
    enrollmentsList.forEach((e: any) => { const k = new Date(e.createdAt).toISOString().slice(0, 7); monthly[k] = (monthly[k] || 0) + 1; });
    return ok({ totals: { students, mentors, staff, bootcamps, batches, applications, enrollments, assignments, certificates, stipends }, attendanceRate: Math.round((present / totalAtt) * 100), statusDist, monthlyEnrollments: monthly, todayAttendance: { present: todayPresent, late: todayLate, checkedOut: todayCheckedOut, onLeave: todayLeave, halfDay: todayHalfDay, totalStudents: students, absent: Math.max(0, students - (todayPresent + todayLate + todayLeave + todayHalfDay)) } });
  } catch (e) { return handleApiError(e); }
}