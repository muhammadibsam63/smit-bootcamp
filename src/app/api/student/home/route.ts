import { connectDB } from "@/lib/db";
import { Enrollment } from "@/lib/models/Academic";
import { Attendance } from "@/lib/models/Attendance";
import { Assignment, Submission } from "@/lib/models/Assignments";
import { Project } from "@/lib/models/ProjectsCertificates";
import { Result } from "@/lib/models/Quizzes";
import { Announcement } from "@/lib/models/Communication";
import { User } from "@/lib/models/User";
import { getSession } from "@/lib/auth/session";
import { fail, ok, handleApiError } from "@/lib/api";
import { dayStartInTz, formatHHMM, shiftInfo } from "@/lib/attendance";
import { getPolicy } from "@/lib/attendance-server";

export async function GET() {
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    await connectDB();

    const [{ policy }, me] = await Promise.all([
      getPolicy(),
      User.findById(s.id).select("name email role profile createdAt"),
    ]);

    const enrollment: any = await Enrollment.findOne({ studentId: s.id, status: "active" })
      .sort({ createdAt: -1 })
      .populate("batchId")
      .lean();

    let batch: any = enrollment?.batchId || null;
    let bootcamp: any = null;
    let campus: any = null;
    let mentors: any[] = [];
    if (batch) {
      const { Batch, Bootcamp, Campus } = await import("@/lib/models/Academic");
      const fullBatch = await Batch.findById(batch._id || batch).populate("bootcampId").populate("campusId").populate("mentorIds", "name email profile").lean() as any;
      batch = fullBatch || batch;
      bootcamp = batch?.bootcampId && typeof batch.bootcampId === "object" ? batch.bootcampId : null;
      campus = batch?.campusId && typeof batch.campusId === "object" ? batch.campusId : null;
      mentors = Array.isArray(batch?.mentorIds) ? batch.mentorIds.filter((m: any) => m && m.name) : [];
      void Bootcamp; void Campus;
    }

    const now = new Date();
    const date = dayStartInTz(now, policy.timezone);
    const [attendance, assignments, submissions, projects, results, announcements] = await Promise.all([
      Attendance.find({ studentId: s.id }).sort({ date: -1 }).limit(400).lean(),
      batch ? Assignment.find({ batchId: batch._id, status: "published" }).sort({ dueDate: 1 }).lean() : Promise.resolve([]),
      Submission.find({ studentId: s.id, status: { $in: ["submitted", "graded", "returned"] } }).lean(),
      Project.find({ studentId: s.id }).sort({ createdAt: -1 }).lean(),
      Result.find({ studentId: s.id }).sort({ createdAt: -1 }).lean(),
      Announcement.find({ $or: [{ audience: "all" }, { audience: "students" }, ...(batch ? [{ audience: "batch", batchId: batch._id }] : [])] } as any).sort({ createdAt: -1 }).limit(10).lean(),
    ]);

    const subMap = new Map<string, any>();
    submissions.forEach((sub: any) => subMap.set(String(sub.assignmentId), sub));
    const attendanceCounts = { present: 0, absent: 0, late: 0, excused: 0 };
    attendance.forEach((a: any) => { if (attendanceCounts[a.status as keyof typeof attendanceCounts] !== undefined) attendanceCounts[a.status as keyof typeof attendanceCounts]++; });
    const totalAtt = attendance.length;
    const attended = attendanceCounts.present + attendanceCounts.late;
    const attendanceRate = totalAtt ? Math.round((attended / totalAtt) * 100) : 0;
    const today = attendance.find((a: any) => new Date(a.date).getTime() === date.getTime()) || null;
    const graded = results.filter((r: any) => r.maxScore > 0);
    const academicAvg = graded.length ? Math.round(graded.reduce((sum: number, r: any) => sum + (r.score / r.maxScore) * 100, 0) / graded.length) : null;

    const shift = shiftInfo(now, policy);
    return ok({
      profile: me,
      enrollment,
      batch: batch ? { _id: batch._id, name: batch.name, code: batch.code, startDate: batch.startDate, endDate: batch.endDate, status: batch.status, capacity: batch.capacity } : null,
      bootcamp: bootcamp ? { _id: bootcamp._id, name: bootcamp.name, description: bootcamp.description, durationWeeks: bootcamp.durationWeeks } : null,
      campus: campus ? { name: campus.name, city: campus.city, address: campus.address } : policy.campus ? { name: policy.campus.name, city: policy.campus.city, address: policy.campus.address } : null,
      mentors: mentors.map((m: any) => ({ _id: m._id, name: m.name, email: m.email, profile: m.profile || {} })),
      attendance: { items: attendance, counts: attendanceCounts, total: totalAtt, rate: attendanceRate, today },
      assignments: assignments.map((a: any) => ({ ...a, submission: subMap.get(String(a._id)) || null })),
      projects,
      results,
      academicAvg,
      announcements,
      policy: {
        timezone: policy.timezone,
        shiftStart: policy.shiftStart,
        shiftEnd: policy.shiftEnd,
        shiftStartLabel: formatHHMM(policy.shiftStart),
        shiftEndLabel: formatHHMM(policy.shiftEnd),
        graceMinutes: policy.graceMinutes,
        minWorkedMinutes: policy.minWorkedMinutes,
        enforceShiftWindow: policy.enforceShiftWindow,
        manualAttendanceEnabled: policy.manualAttendanceEnabled,
        geofenceEnabled: policy.geofenceEnabled,
        campusName: policy.campus?.name || null,
      },
      shift,
    });
  } catch (e) { return handleApiError(e); }
}
