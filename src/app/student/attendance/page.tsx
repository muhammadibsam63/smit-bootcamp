"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { CalendarCheck, CheckCircle2, XCircle, Clock, Percent, History, Wrench } from "@/components/icons";
import { CheckInCard } from "@/components/CheckInCard";
import { RoleAttendanceScanner } from "@/components/RoleAttendanceScanner";
import { QrCode } from "@/components/icons";
import { AttendanceCalendar } from "@/components/AttendanceCalendar";
import { CorrectionRequests } from "@/components/CorrectionRequests";
import { formatTime, durationBetween, formatMinutes } from "@/lib/attendance";

export default function StudentAttendance() {
  const [manualEnabled, setManualEnabled] = useState(true);
  const [items, setItems] = useState<any[]>([]);
  const [timezone, setTimezone] = useState("Asia/Karachi");
  const [loading, setLoading] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/attendance", { credentials: "include" });
      const json = await res.json();
      if (res.ok) setItems(json.data?.items || []);
    } catch { /* ignore */ }
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    fetch("/api/attendance/settings", { credentials: "include" }).then((r) => r.json()).then((j) => { if (j.data?.policy?.timezone) setTimezone(j.data.policy.timezone); setManualEnabled(j.data?.policy?.manualAttendanceEnabled !== false); }).catch(() => {});
  }, []);

  const onUpdate = useCallback(() => { setRefreshKey((k) => k + 1); load(); }, [load]);

  const summary = useMemo(() => {
    const c = { present: 0, absent: 0, late: 0, excused: 0 };
    items.forEach((a: any) => { if (c[a.status as keyof typeof c] !== undefined) c[a.status as keyof typeof c]++; });
    const total = items.length;
    const attended = c.present + c.late;
    return { ...c, total, rate: total ? Math.round((attended / total) * 100) : 0 };
  }, [items]);

  const cards = [
    { label: "Attendance rate", value: `${summary.rate}%`, icon: Percent, tone: "bg-[#075B49]/10 text-[#075B49] dark:text-[#7FC1EA]" },
    { label: "Present", value: summary.present, icon: CheckCircle2, tone: "bg-[#16A36A]/12 text-[#08745B] dark:text-[#B9E5D5]" },
    { label: "Late", value: summary.late, icon: Clock, tone: "bg-[#F5C45E]/18 text-[#96600F] dark:text-[#F8D488]" },
    { label: "Absent", value: summary.absent, icon: XCircle, tone: "bg-[#DC4545]/12 text-[#B42323] dark:text-[#F3B4B4]" },
  ];

  return (
    <div className="space-y-6">
      <div>
        <p className="eyebrow"><CalendarCheck className="h-3.5 w-3.5" /> Attendance</p>
        <h2 className="mt-1.5 font-display text-[1.7rem] font-extrabold tracking-[-0.03em] text-primary">My Attendance</h2>
        <p className="mt-1.5 text-sm text-muted">Scan the QR displayed by HR when you arrive and when you leave. See your status, calendar, history and correction requests in one place.</p>
      </div>

      <div className="card flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#075B49] to-[#08745B] text-white"><QrCode className="h-5 w-5" /></span>
          <div>
            <p className="font-display text-base font-bold text-primary">Scan HR Attendance QR</p>
            <p className="mt-0.5 text-sm text-muted">Point your camera at the live QR shown by HR at campus.</p>
          </div>
        </div>
        <Link href="#scan-qr" className="btn btn-primary btn-sm shrink-0">Open scanner</Link>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <RoleAttendanceScanner onChanged={onUpdate} showHistory={false} />
        {manualEnabled && <CheckInCard key={refreshKey} onUpdate={onUpdate} />}
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {cards.map((c) => (
          <div key={c.label} className="card flex flex-col justify-between p-5">
            <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${c.tone}`}><c.icon className="h-5 w-5" /></span>
            <div className="mt-4">
              <p className="font-display text-2xl font-extrabold text-primary">{c.value}</p>
              <p className="text-sm text-muted">{c.label}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.05fr_0.95fr]">
        <AttendanceCalendar items={items} timezone={timezone} />
        <div id="attendance-history" className="card scroll-mt-24 p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="icon-tile h-10 w-10 rounded-xl"><History className="h-5 w-5" /></span>
              <div>
                <h3 className="font-display text-[16px] font-bold text-primary">Attendance history</h3>
                <p className="text-xs text-muted">Your latest check-in and check-out records</p>
              </div>
            </div>
            <span className="chip">{summary.total} day{summary.total === 1 ? "" : "s"}</span>
          </div>
          {loading ? (
            <div className="mt-4 skeleton h-52" />
          ) : items.length === 0 ? (
            <div className="mt-4 rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted">No attendance records yet. Scan the HR QR to create your first record.</div>
          ) : (
            <div className="mt-4 max-h-[26rem] space-y-2 overflow-y-auto pr-1">
              {items.map((a) => (
                <div key={a._id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-bg/40 px-4 py-3">
                  <div>
                    <p className="text-sm font-semibold text-primary">{new Date(a.date).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" })}</p>
                    <p className="mt-0.5 text-xs text-muted">In {formatTime(a.checkInAt, timezone)} · Out {formatTime(a.checkOutAt, timezone)} · {a.workedMinutes ? formatMinutes(a.workedMinutes) : durationBetween(a.checkInAt, a.checkOutAt)}</p>
                  </div>
                  <span className={`badge ${a.status === "present" ? "bg-[#16A36A]/12 text-[#08745B] dark:text-[#B9E5D5]" : a.status === "late" ? "bg-[#F5C45E]/20 text-[#96600F] dark:text-[#F8D488]" : a.status === "absent" ? "bg-[#DC4545]/12 text-[#B42323] dark:text-[#F3B4B4]" : "bg-[#0879D5]/15 text-[#065E9E] dark:text-[#BFE0F5]"}`}>{a.status}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="card p-5 sm:p-6">
        <div className="flex items-center gap-2.5">
          <span className="icon-tile h-10 w-10 rounded-xl"><Wrench className="h-5 w-5" /></span>
          <div>
            <h3 className="font-display text-[16px] font-bold text-primary">Correction requests</h3>
            <p className="text-xs text-muted">Ask HR to fix a missing or wrong time. Approved changes update your record above.</p>
          </div>
        </div>
        <div className="mt-4"><CorrectionRequests mode="self" onReviewed={onUpdate} /></div>
      </div>
    </div>
  );
}
