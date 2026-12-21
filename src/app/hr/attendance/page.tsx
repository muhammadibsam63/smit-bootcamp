"use client";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { CalendarCheck } from "@/components/icons";
import { EnterpriseAttendance, type EnterpriseSection } from "@/components/EnterpriseAttendance";

/** Old ?tab= links keep working: they land on the matching enterprise section. */
const LEGACY_TABS: Record<string, EnterpriseSection> = {
  overview: "overview",
  "qr-display": "qr",
  qr: "qr",
  scanner: "qr",
  manual: "manual",
  history: "history",
  corrections: "corrections",
  policy: "policies",
  reports: "analytics",
};

const SECTIONS: EnterpriseSection[] = [
  "overview", "qr", "live", "manual", "history", "corrections", "policies",
  "campus", "shifts", "holidays", "notifications", "analytics", "security", "devices",
];

function Inner() {
  const sp = useSearchParams();
  const requested = sp.get("section") ?? sp.get("tab");
  const initialSection: EnterpriseSection =
    requested && SECTIONS.includes(requested as EnterpriseSection)
      ? (requested as EnterpriseSection)
      : requested && LEGACY_TABS[requested]
        ? LEGACY_TABS[requested]
        : "overview";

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

      <EnterpriseAttendance key={initialSection} initialSection={initialSection} />
    </div>
  );
}

export default function AttendancePage() {
  return <Suspense fallback={<div className="skeleton h-96" />}><Inner /></Suspense>;
}
