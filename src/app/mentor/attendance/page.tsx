"use client";
import { CheckInCard } from "@/components/CheckInCard";
import { AttendanceManager } from "@/components/AttendanceManager";
import { CalendarCheck } from "lucide-react";

export default function MentorAttendance() {
  return (
    <div className="space-y-6">
      <div>
        <p className="eyebrow"><CalendarCheck className="h-3.5 w-3.5" /> Attendance</p>
        <h2 className="mt-1.5 font-display text-[1.7rem] font-extrabold tracking-[-0.03em] text-primary">Attendance</h2>
        <p className="mt-1.5 text-sm text-muted">Check in for the day and mark attendance for your batches.</p>
      </div>
      <div className="max-w-2xl"><CheckInCard title="My Attendance" /></div>
      <AttendanceManager />
    </div>
  );
}
