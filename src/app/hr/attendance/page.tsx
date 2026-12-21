"use client";
import { Suspense, useCallback, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  BarChart3, CalendarCheck, ClipboardCheck, History, LayoutDashboard, ScanLine, Settings2, Wrench,
} from "@/components/icons";
import { HrAttendanceOverview } from "@/components/HrAttendanceOverview";
import { ManualAttendance } from "@/components/ManualAttendance";
import { HrQrCommandCenter } from "@/components/HrQrCommandCenter";
import { HrAttendanceHistory } from "@/components/HrAttendanceHistory";
import { HrAttendanceReports } from "@/components/HrAttendanceReports";
import { AttendancePolicyPanel } from "@/components/AttendancePolicyPanel";
import { CorrectionRequests } from "@/components/CorrectionRequests";

const TABS = [
  { key: "overview", label: "Overview", icon: LayoutDashboard },
  { key: "qr-display", label: "QR Display", icon: ScanLine },
  { key: "manual", label: "Manual Attendance", icon: ClipboardCheck },
  { key: "history", label: "Attendance History", icon: History },
  { key: "corrections", label: "Corrections", icon: Wrench },
  { key: "policy", label: "Policy & GPS", icon: Settings2 },
  { key: "reports", label: "Reports", icon: BarChart3 },
] as const;

type TabKey = (typeof TABS)[number]["key"];

/** Old links (?tab=qr) land on the scanner instead of a removed tab. */
const LEGACY_TABS: Record<string, TabKey> = { qr: "qr-display", scanner: "qr-display" };

function Inner() {
  const sp = useSearchParams();
  const urlTab = sp.get("tab");
  const initialTab: TabKey =
    urlTab && TABS.some((x) => x.key === urlTab) ? (urlTab as TabKey)
    : urlTab && LEGACY_TABS[urlTab] ? LEGACY_TABS[urlTab]
    : "overview";
  const [tab, setTab] = useState<TabKey>(initialTab);
  const [refreshKey, setRefreshKey] = useState(0);
  const reload = useCallback(() => setRefreshKey((k) => k + 1), []);

  return (
    <div className="space-y-6">
      <div className="relative overflow-hidden rounded-[1.75rem] bg-gradient-to-br from-[#075B49] via-[#075B49] to-[#08745B] p-6 text-white shadow-[0_30px_70px_-30px_rgba(0,61,50,0.7)] sm:p-8">
        <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-[#08745B]/40 blur-3xl motion-safe:animate-blob" aria-hidden="true" />
        <div className="pointer-events-none absolute inset-0 bg-grid opacity-15" aria-hidden="true" />
        <div className="relative">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-3 py-1 text-xs font-semibold text-white/90 backdrop-blur"><CalendarCheck className="h-3.5 w-3.5" /> Attendance Command Center</span>
          <h2 className="mt-3 font-display text-[1.9rem] font-extrabold tracking-[-0.03em] sm:text-[2.4rem]">Attendance</h2>
          <p className="mt-2 max-w-2xl text-sm text-white/80">Live overview, HR QR display for students, mentors and staff to scan, audited manual marking, full history, corrections, campus GPS policy and reports — all from real database records.</p>
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5 rounded-2xl border border-border bg-card p-1.5 shadow-sm" role="tablist" aria-label="Attendance sections">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = tab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(t.key)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${active ? "bg-[#075B49] text-white shadow" : "text-muted hover:bg-light-blue hover:text-primary"}`}
            >
              <Icon className="h-4 w-4" /> {t.label}
            </button>
          );
        })}
      </div>

      {tab === "overview" && (
        <HrAttendanceOverview key={`overview-${refreshKey}`} onOpenManual={() => setTab("manual")} />
      )}
      {tab === "qr-display" && <HrQrCommandCenter onChanged={reload} />}
      {tab === "manual" && <ManualAttendance />}
      {tab === "history" && <HrAttendanceHistory refreshKey={refreshKey} />}
      {tab === "corrections" && (
        <div className="card p-5 sm:p-6">
          <div className="flex items-center gap-2.5">
            <span className="icon-tile h-10 w-10 rounded-xl"><Wrench className="h-5 w-5" /></span>
            <div>
              <h3 className="font-display text-[16px] font-bold text-primary">Correction requests</h3>
              <p className="text-xs text-muted">Approve or reject user requests. Original records are preserved in the attendance history.</p>
            </div>
          </div>
          <div className="mt-4"><CorrectionRequests mode="hr" onReviewed={reload} /></div>
        </div>
      )}
      {tab === "policy" && <div className="max-w-3xl"><AttendancePolicyPanel key={refreshKey} onSaved={reload} /></div>}
      {tab === "reports" && <HrAttendanceReports refreshKey={refreshKey} />}
    </div>
  );
}

export default function AttendancePage() {
  return <Suspense fallback={<div className="skeleton h-96" />}><Inner /></Suspense>;
}
