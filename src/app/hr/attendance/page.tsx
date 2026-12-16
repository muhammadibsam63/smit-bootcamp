"use client";
import { useCallback, useState } from "react";
import { CheckInCard } from "@/components/CheckInCard";
import { AttendanceManager } from "@/components/AttendanceManager";
import { AttendancePolicyPanel } from "@/components/AttendancePolicyPanel";
import { CorrectionRequests } from "@/components/CorrectionRequests";
import { Wrench, CalendarCheck } from "lucide-react";

export default function AttendancePage() {
  const [refreshKey, setRefreshKey] = useState(0);
  const [managerKey, setManagerKey] = useState(0);
  const reload = useCallback(() => { setRefreshKey((k) => k + 1); setManagerKey((k) => k + 1); }, []);

  return (
    <div className="space-y-6">
      <div>
        <p className="eyebrow"><CalendarCheck className="h-3.5 w-3.5" /> Attendance</p>
        <h2 className="mt-1.5 font-display text-[1.7rem] font-extrabold tracking-[-0.03em] text-primary">Attendance Command</h2>
        <p className="mt-1.5 text-sm text-muted">Track your own attendance, set the daily shift and campus geofence, mark attendance for any batch and review correction requests.</p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <CheckInCard key={refreshKey} title="My Attendance" onUpdate={reload} />
        <AttendancePolicyPanel onSaved={reload} />
      </div>

      <AttendanceManager key={managerKey} />

      <div className="card p-5 sm:p-6">
        <div className="flex items-center gap-2.5">
          <span className="icon-tile h-10 w-10 rounded-xl"><Wrench className="h-5 w-5" /></span>
          <div>
            <h3 className="font-display text-[16px] font-bold text-primary">Correction requests</h3>
            <p className="text-xs text-muted">Approve or reject student and staff requests to fix attendance times.</p>
          </div>
        </div>
        <div className="mt-4"><CorrectionRequests mode="hr" onReviewed={reload} /></div>
      </div>
    </div>
  );
}
