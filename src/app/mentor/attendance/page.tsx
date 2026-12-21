"use client";
import { CheckInCard } from "@/components/CheckInCard";
import { RoleAttendanceScanner } from "@/components/RoleAttendanceScanner";
import { AttendanceManager } from "@/components/AttendanceManager";
import { CalendarCheck } from "@/components/icons";

export default function MentorAttendance() {
  return (
    <div className="space-y-6">
      <div>
        <p className="eyebrow"><CalendarCheck className="h-3.5 w-3.5" /> Attendance</p>
        <h2 className="mt-1.5 font-display text-[1.7rem] font-extrabold tracking-[-0.03em] text-primary">My Attendance</h2>
        <p className="mt-1.5 text-sm text-muted">Scan the QR displayed by HR when you arrive and when you leave. You can also mark attendance for your assigned batches below.</p>
      </div>
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <RoleAttendanceScanner />
        <CheckInCard title="My Attendance" />
      </div>
      <section aria-labelledby="assigned-attendance-heading" className="space-y-4">
        <div>
          <h3 id="assigned-attendance-heading" className="font-display text-lg font-extrabold tracking-tight text-primary">Assigned batches</h3>
          <p className="mt-0.5 text-sm text-muted">Mark and review attendance for the batches assigned to you. Your own history is in your attendance card above.</p>
        </div>
        <AttendanceManager />
      </section>
    </div>
  );
}
