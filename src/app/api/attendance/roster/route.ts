import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { User } from "@/lib/models/User";
import { Attendance } from "@/lib/models/Attendance";
import { getSession } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/permissions";
import { fail, ok, handleApiError } from "@/lib/api";
import { dayStartInTz } from "@/lib/attendance";
import { getPolicy } from "@/lib/attendance-server";

export async function GET(req: NextRequest) {
  try {
    const s = await getSession();
    if (!s) return fail("Unauthenticated", 401);
    if (s.role !== "hr" && !hasPermission(s, "attendance.read")) return fail("Forbidden", 403);
    await connectDB();
    const { policy } = await getPolicy();
    const now = new Date();
    const url = new URL(req.url);
    const dateParam = url.searchParams.get("date");
    const date = dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam)
      ? dayStartInTz(new Date(`${dateParam}T12:00:00Z`), policy.timezone)
      : dayStartInTz(now, policy.timezone);

    const students = await User.find({ role: "student", status: "active", deletedAt: { $exists: false } })
      .select("name email profile")
      .sort({ name: 1 });
    const records = await Attendance.find({ date }).populate("studentId", "name email");
    const byUser = new Map<string, any>();
    records.forEach((r: any) => {
      const sid = (r.studentId?._id || r.studentId)?.toString();
      if (sid) byUser.set(sid, r);
    });

    const present: any[] = [];
    const late: any[] = [];
    const absent: any[] = [];
    const leave: any[] = [];
    const halfDay: any[] = [];
    students.forEach((st: any) => {
      const rec = byUser.get(st._id.toString());
      const item = { student: { id: st._id.toString(), name: st.name, email: st.email, avatarUrl: st.profile?.avatarUrl }, record: rec || null };
      if (rec?.status === "leave") leave.push(item);
      else if (rec?.status === "half_day") halfDay.push(item);
      else if (!rec || !rec.checkInAt) absent.push(item);
      else if (rec.status === "late") late.push(item);
      else present.push(item);
    });

    return ok({
      date,
      timezone: policy.timezone,
      total: students.length,
      presentCount: present.length,
      lateCount: late.length,
      absentCount: absent.length,
      leaveCount: leave.length,
      halfDayCount: halfDay.length,
      present,
      late,
      absent,
      leave,
      halfDay,
    });
  } catch (e) {
    return handleApiError(e);
  }
}
