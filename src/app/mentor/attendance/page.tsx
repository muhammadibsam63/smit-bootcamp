"use client";
import { CheckInCard } from "@/components/CheckInCard";
import { MyQrCard } from "@/components/MyQrCard";
import { AttendanceManager } from "@/components/AttendanceManager";
import { CalendarCheck } from "lucide-react";

export default function MentorAttendance() {
  return (
    <div className="space-y-6">
      <div>
        <p className="eyebrow"><CalendarCheck className="h-3.5 w-3.5" /> Attendance</p>
        <h2 className="mt-1.5 font-display text-[1.7rem] font-extrabold tracking-[-0.03em] text-primary">My Attendance</h2>
        <p className="mt-1.5 text-sm text-muted">Check in or out for your own shift, show your one-time QR to HR, and mark attendance for your assigned batches.</p>
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <CheckInCard title="My Attendance" />
        <MyQrCard />
      </div>
      <AttendanceManager />
    </div>
  );
}
