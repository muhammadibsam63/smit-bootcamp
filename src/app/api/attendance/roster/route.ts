import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { User } from "@/lib/models/User";
import { Attendance } from "@/lib/models/Attendance";
import { getSession } from "@/lib/auth/session";
import { fail, ok, handleApiError } from "@/lib/api";
import { dayStartInTz } from "@/lib/attendance";
import { getPolicy } from "@/lib/attendance-server";

export async function GET(req: NextRequest) {
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    if (s.role !== "hr" && s.role !== "staff" && s.role !== "mentor") return fail("Forbidden", 403);
    await connectDB();
    const { policy } = await getPolicy();
    const now = new Date();
    const date = dayStartInTz(now, policy.timezone);

    const students = await User.find({ role: "student", status: "active" }).select("name email profile").sort({ name: 1 });
    const records = await Attendance.find({ date }).populate("studentId", "name email");
    const byStudent = new Map<string, any>();
    records.forEach((r: any) => { const sid = (r.studentId?._id || r.studentId)?.toString(); if (sid) byStudent.set(sid, r); });

    const present: any[] = [];
    const late: any[] = [];
    const absent: any[] = [];
    students.forEach((st: any) => {
      const rec = byStudent.get(st._id.toString());
      const item = { student: { id: st._id.toString(), name: st.name, email: st.email, avatarUrl: st.profile?.avatarUrl }, record: rec || null };
      if (!rec || !rec.checkInAt) absent.push(item);
      else if (rec.status === "late") late.push(item);
      else present.push(item);
    });

    return ok({ date, timezone: policy.timezone, total: students.length, presentCount: present.length, lateCount: late.length, absentCount: absent.length, present, late, absent });
  } catch (e) { return handleApiError(e); }
}