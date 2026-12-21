"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle, BarChart3, Briefcase, Clock3, Download, GraduationCap, LogIn, LogOut,
  Palmtree, Percent, RefreshCw, UserCheck, Users, UserX,
} from "@/components/icons";

/**
 * Attendance Reports — summary cards from real records:
 *  - GET /api/attendance/overview?date&role=all|student|staff|mentor
 *    -> data.kpis { present, late, absent, leave, halfDay, rate, active }
 *       (absent includes active users with no record that day)
 *  - GET /api/reports/attendance?from=date&to=date
 *    -> data.rows[] for "currently in" (check-in, no check-out) / checked out.
 */

type Kpis = {
  present: number; late: number; absent: number; leave: number;
  halfDay: number; pending: number; rate: number; active: number;
};

type ReportRow = { role: string; status: string; checkIn: string; checkOut: string };

const EMPTY_KPIS: Kpis = { present: 0, late: 0, absent: 0, leave: 0, halfDay: 0, pending: 0, rate: 0, active: 0 };
const ROLES = [
  { key: "student", label: "Students", icon: GraduationCap, tone: "bg-[#08745B]/10 text-[#075B49]" },
  { key: "staff", label: "Staff", icon: Briefcase, tone: "bg-[#0879D5]/15 text-[#065E9E]" },
  { key: "mentor", label: "Mentors", icon: Users, tone: "bg-[#16A36A]/12 text-[#08745B]" },
] as const;

function karachiToday() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Karachi" }).format(new Date());
}

function fmtDate(key: string) {
  const d = new Date(`${key}T12:00:00.000Z`);
  return Number.isNaN(d.getTime())
    ? key
    : d.toLocaleDateString("en-GB", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long", year: "numeric" });
}

async function fetchData(url: string) {
  const res = await fetch(url, { credentials: "include" });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.success === false) throw new Error(json.error || "Could not load attendance report.");
  return json.data;
}

function csvCell(v: unknown) {
  const s = v === null || v === undefined ? "" : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function HrAttendanceReports({ refreshKey = 0 }: { refreshKey?: number }) {
  const today = karachiToday();
  const [date, setDate] = useState(today);
  const [all, setAll] = useState<Kpis>(EMPTY_KPIS);
  const [byRoleKpis, setByRoleKpis] = useState<Record<string, Kpis>>({});
  const [rows, setRows] = useState<ReportRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    void refreshKey; // changing refreshKey re-runs this fetch
    setLoading(true);
    setError("");
    const overview = (role: string) =>
      fetchData(`/api/attendance/overview?${new URLSearchParams({ date, from: date, to: date, role }).toString()}`);
    const [allRes, studentRes, staffRes, mentorRes, rowsRes] = await Promise.allSettled([
      overview("all"), overview("student"), overview("staff"), overview("mentor"),
      fetchData(`/api/reports/attendance?${new URLSearchParams({ from: date, to: date }).toString()}`),
    ]);
    if (allRes.status === "rejected") {
      setError(allRes.reason?.message || "Could not load attendance report.");
      setAll(EMPTY_KPIS);
      setByRoleKpis({});
      setRows([]);
    } else {
      setAll({ ...EMPTY_KPIS, ...(allRes.value?.kpis || {}) });
      const kpisOf = (r: PromiseSettledResult<any>) =>
        r.status === "fulfilled" ? { ...EMPTY_KPIS, ...(r.value?.kpis || {}) } : EMPTY_KPIS;
      setByRoleKpis({ student: kpisOf(studentRes), staff: kpisOf(staffRes), mentor: kpisOf(mentorRes) });
      setRows(rowsRes.status === "fulfilled" && Array.isArray(rowsRes.value?.rows) ? rowsRes.value.rows : []);
      if (rowsRes.status === "rejected") {
        setError("Summary loaded, but check-in / check-out detail could not be loaded.");
      }
    }
    setLoading(false);
    // refreshKey forces a refetch after a QR confirm / correction review.
  }, [date, refreshKey]);

  useEffect(() => { void load(); }, [load]);

  const presence = useMemo(() => {
    const count = (list: ReportRow[]) => ({
      currentlyIn: list.filter((r) => r.checkIn && !r.checkOut).length,
      checkedOut: list.filter((r) => r.checkOut).length,
    });
    const perRole: Record<string, { currentlyIn: number; checkedOut: number }> = {};
    ROLES.forEach(({ key }) => { perRole[key] = count(rows.filter((r) => r.role === key)); });
    return { ...count(rows), perRole };
  }, [rows]);

  const cards = [
    { label: "Present", value: all.present, sub: "checked in on time", icon: UserCheck, tone: "bg-[#16A36A]/12 text-[#16A36A]" },
    { label: "Absent", value: all.absent, sub: "no attendance record", icon: UserX, tone: "bg-[#DC4545]/12 text-[#DC4545]" },
    { label: "Late", value: all.late, sub: "checked in late", icon: Clock3, tone: "bg-[#F5C45E]/20 text-[#96600F]" },
    { label: "Currently in", value: presence.currentlyIn, sub: "checked in, not out yet", icon: LogIn, tone: "bg-[#08745B]/12 text-[#075B49]" },
    { label: "Checked out", value: presence.checkedOut, sub: "completed the day", icon: LogOut, tone: "bg-[#16A36A]/12 text-[#08745B]" },
    { label: "On leave", value: all.leave, sub: all.halfDay ? `plus ${all.halfDay} half day` : "approved leave", icon: Palmtree, tone: "bg-[#0879D5]/15 text-[#065E9E]" },
    { label: "Attendance rate", value: `${all.rate}%`, sub: "present, late & half day", icon: Percent, tone: "bg-[#08745B]/12 text-[#075B49]" },
    { label: "Active users", value: all.active, sub: "students, staff & mentors", icon: Users, tone: "bg-[#075B49]/8 text-[#075B49]" },
  ];

  const exportCsv = () => {
    const lines: string[][] = [
      ["Attendance report", date],
      [],
      ["Metric", "Value"],
      ["Present", String(all.present)],
      ["Absent", String(all.absent)],
      ["Late", String(all.late)],
      ["Currently in", String(presence.currentlyIn)],
      ["Checked out", String(presence.checkedOut)],
      ["On leave", String(all.leave)],
      ["Half day", String(all.halfDay)],
      ["Attendance rate (%)", String(all.rate)],
      ["Active users", String(all.active)],
      [],
      ["Role", "Active", "Present", "Late", "Absent", "On leave", "Half day", "Currently in", "Checked out", "Attendance rate (%)"],
      ...ROLES.map(({ key, label }) => {
        const k = byRoleKpis[key] || EMPTY_KPIS;
        const p = presence.perRole[key] || { currentlyIn: 0, checkedOut: 0 };
        return [label, k.active, k.present, k.late, k.absent, k.leave, k.halfDay, p.currentlyIn, p.checkedOut, k.rate].map(String);
      }),
    ];
    const csv = "\uFEFF" + lines.map((l) => l.map(csvCell).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `attendance-report-${date}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="card overflow-hidden" aria-label="Attendance reports">
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-5 sm:px-6">
        <div className="flex items-center gap-2.5">
          <span className="icon-tile h-10 w-10 rounded-xl"><BarChart3 className="h-5 w-5" /></span>
          <div>
            <h3 className="font-display text-[16px] font-bold text-primary">Attendance Reports</h3>
            <p className="text-xs text-muted">{fmtDate(date)} · Asia/Karachi · from real attendance records</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="block">
            <span className="sr-only">Report date</span>
            <input
              type="date"
              className="input !w-auto !py-2 text-sm"
              value={date}
              max={today}
              onChange={(e) => e.target.value && setDate(e.target.value)}
              aria-label="Report date"
            />
          </label>
          {date !== today && (
            <button type="button" onClick={() => setDate(today)} className="btn btn-secondary btn-sm">Today</button>
          )}
          <button type="button" onClick={() => void load()} className="btn btn-ghost btn-sm" aria-label="Refresh attendance report">
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "motion-safe:animate-spin" : ""}`} /> Refresh
          </button>
          <button
            type="button"
            onClick={exportCsv}
            disabled={loading}
            className="btn btn-primary btn-sm disabled:opacity-50"
            aria-label={`Export attendance report for ${date} as CSV`}
          >
            <Download className="h-3.5 w-3.5" /> Export CSV
          </button>
        </div>
      </div>

      <div className="p-5 sm:p-6">
        {error && (
          <p role="alert" className="mb-4 flex items-start gap-2 rounded-2xl border border-[#DC4545]/25 bg-[#DC4545]/[0.06] px-4 py-3 text-sm font-medium text-[#B42323]">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
          </p>
        )}

        {loading ? (
          <div aria-label="Loading attendance report">
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => <div key={i} className="skeleton h-28 rounded-3xl" />)}
            </div>
            <div className="mt-4 grid gap-3 lg:grid-cols-3">
              {[0, 1, 2].map((i) => <div key={i} className="skeleton h-44 rounded-3xl" />)}
            </div>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {cards.map((c) => {
                const Icon = c.icon;
                return (
                  <div key={c.label} className="rounded-3xl border border-border bg-gradient-to-br from-white to-[#E7F4ED]/50 p-4">
                    <span className={`inline-flex h-10 w-10 items-center justify-center rounded-2xl ${c.tone}`}>
                      <Icon className="h-5 w-5" />
                    </span>
                    <p className="mt-3 font-display text-3xl font-extrabold tracking-tight text-primary">{c.value}</p>
                    <p className="mt-0.5 text-sm font-bold text-primary">{c.label}</p>
                    <p className="text-xs text-muted">{c.sub}</p>
                  </div>
                );
              })}
            </div>

            <h4 className="mt-6 font-display text-[15px] font-bold text-primary">By role</h4>
            <div className="mt-3 grid gap-3 lg:grid-cols-3">
              {ROLES.map(({ key, label, icon: Icon, tone }) => {
                const k = byRoleKpis[key] || EMPTY_KPIS;
                const p = presence.perRole[key] || { currentlyIn: 0, checkedOut: 0 };
                const stats: [string, number][] = [
                  ["Present", k.present],
                  ["Late", k.late],
                  ["Absent", k.absent],
                  ["On leave", k.leave],
                  ["Currently in", p.currentlyIn],
                  ["Checked out", p.checkedOut],
                ];
                return (
                  <div key={key} className="rounded-3xl border border-border bg-bg/40 p-4">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span className={`inline-flex h-10 w-10 items-center justify-center rounded-2xl ${tone}`}>
                          <Icon className="h-5 w-5" />
                        </span>
                        <div>
                          <p className="font-display text-[15px] font-bold text-primary">{label}</p>
                          <p className="text-xs text-muted">{k.active} active</p>
                        </div>
                      </div>
                      <span className="rounded-full bg-[#E7F4ED] px-3 py-1 text-sm font-extrabold text-[#075B49]" aria-label={`${label} attendance rate ${k.rate} percent`}>
                        {k.rate}%
                      </span>
                    </div>
                    <div
                      className="mt-3 h-2 overflow-hidden rounded-full bg-[#E7F4ED]"
                      role="progressbar"
                      aria-valuenow={k.rate}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-label={`${label} attendance rate`}
                    >
                      <div className="h-full rounded-full bg-gradient-to-r from-[#08745B] to-[#16A36A]" style={{ width: `${Math.min(100, Math.max(0, k.rate))}%` }} />
                    </div>
                    <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
                      {stats.map(([name, value]) => (
                        <div key={name} className="rounded-2xl bg-white px-2 py-2 ring-1 ring-border/70">
                          <dd className="font-display text-lg font-extrabold text-primary">{value}</dd>
                          <dt className="text-[10px] font-bold uppercase tracking-wide text-muted">{name}</dt>
                        </div>
                      ))}
                    </dl>
                  </div>
                );
              })}
            </div>

            <p className="mt-4 text-[11.5px] leading-relaxed text-muted">
              Absent counts active users with no attendance record on this date. “Currently in” means a
              check-in exists with no check-out yet. For row-by-row detail and filtered exports, use the
              Attendance History tab.
            </p>
          </>
        )}
      </div>
    </section>
  );
}
