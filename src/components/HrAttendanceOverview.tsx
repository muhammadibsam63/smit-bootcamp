"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid } from "recharts";
import { CalendarCheck, Users, UserCheck, UserX, Clock3, Palmtree, Hourglass, Percent, ChevronLeft, ChevronRight, Filter, RefreshCw } from "@/components/icons";

const KPI_TONES = {
  blue: "bg-[#08745B]/10 text-[#075B49]",
  green: "bg-[#16A36A]/12 text-[#16A36A]",
  amber: "bg-[#F5C45E]/18 text-[#96600F]",
  red: "bg-[#DC4545]/12 text-[#DC4545]",
  violet: "bg-[#0879D5]/14 text-[#065E9E]",
  teal: "bg-[#16A36A]/12 text-[#08745B]",
};

function localToday() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function HrAttendanceOverview({ onOpenManual }: { onOpenManual?: () => void }) {
  const today = localToday();
  const [date, setDate] = useState(today);
  const [from, setFrom] = useState(() => { const d = new Date(); d.setDate(d.getDate() - 13); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; });
  const [to, setTo] = useState(today);
  const [role, setRole] = useState("student");
  const [batchId, setBatchId] = useState("");
  const [bootcampId, setBootcampId] = useState("");
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [monthCursor, setMonthCursor] = useState(() => today.slice(0, 7));

  const load = useCallback(async () => {
    setLoading(true); setError("");
    const params = new URLSearchParams({ date, from, to, role });
    if (batchId) params.set("batchId", batchId);
    if (bootcampId) params.set("bootcampId", bootcampId);
    try {
      const res = await fetch(`/api/attendance/overview?${params.toString()}`, { credentials: "include" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not load attendance overview");
      setData(json.data);
    } catch (e: any) { setError(e.message); }
    setLoading(false);
  }, [date, from, to, role, batchId, bootcampId]);

  useEffect(() => { load(); }, [load]);

  const kpis = data?.kpis;
  const cards = [
    { label: "Present today", value: kpis?.present ?? 0, icon: UserCheck, tone: KPI_TONES.green },
    { label: "Absent today", value: kpis?.absent ?? 0, icon: UserX, tone: KPI_TONES.red },
    { label: "Late today", value: kpis?.late ?? 0, icon: Clock3, tone: KPI_TONES.amber },
    { label: "On leave", value: kpis?.leave ?? 0, icon: Palmtree, tone: KPI_TONES.violet },
    { label: "Half day", value: kpis?.halfDay ?? 0, icon: Hourglass, tone: KPI_TONES.teal },
    { label: "Attendance rate", value: kpis?.rate ?? 0, suffix: "%", icon: Percent, tone: KPI_TONES.blue },
    { label: "Currently checked in", value: kpis?.checkedIn ?? 0, icon: UserCheck, tone: KPI_TONES.teal },
    { label: "Checked out", value: kpis?.checkedOut ?? 0, icon: CalendarCheck, tone: KPI_TONES.blue },
    { label: "Pending corrections", value: kpis?.pendingCorrections ?? 0, icon: Hourglass, tone: KPI_TONES.amber },
    { label: "Total eligible users", value: kpis?.eligible ?? kpis?.active ?? 0, icon: Users, tone: KPI_TONES.blue },
  ];

  const options = data?.options || {};
  const filteredBatches = useMemo(
    () => (bootcampId ? (options.batches || []).filter((b: any) => b.bootcampId === bootcampId) : options.batches || []),
    [options.batches, bootcampId]
  );

  // Month calendar grid
  const calendar = data?.calendar && Object.keys(data.calendar).some((k) => k.startsWith(monthCursor)) ? data.calendar : (data?.calendar || {});
  const monthDays = useMemo(() => {
    const [y, m] = monthCursor.split("-").map(Number);
    const first = new Date(Date.UTC(y, m - 1, 1));
    const startPad = first.getUTCDay();
    const total = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const cells: { key: string | null; day: number | null }[] = [];
    for (let i = 0; i < startPad; i++) cells.push({ key: null, day: null });
    for (let d = 1; d <= total; d++) cells.push({ key: `${monthCursor}-${String(d).padStart(2, "0")}`, day: d });
    return cells;
  }, [monthCursor]);

  const shiftMonth = (delta: number) => {
    const [y, m] = monthCursor.split("-").map(Number);
    const d = new Date(Date.UTC(y, m - 1 + delta, 1));
    setMonthCursor(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`);
  };

  const dayCellClass = (key: string | null) => {
    if (!key) return "";
    const c = calendar[key];
    const total = c ? c.present + c.late + c.leave + c.halfDay + c.absent : 0;
    if (!c || total === 0) return key === today ? "border-royal/50 bg-light-blue/70" : "border-border bg-bg/40";
    const rate = (c.present + c.late + c.halfDay) / total;
    if (rate >= 0.8) return "border-[#16A36A]/40 bg-[#16A36A]/15";
    if (rate >= 0.5) return "border-[#F5C45E]/50 bg-[#F5C45E]/20";
    return "border-[#DC4545]/40 bg-[#DC4545]/12";
  };

  if (loading && !data) {
    return <div className="space-y-4"><div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{[1, 2, 3, 4, 5, 6, 7].map((i) => <div key={i} className="skeleton h-28" />)}</div><div className="skeleton h-72" /></div>;
  }

  return (
    <div className="space-y-6">
      {/* Filters */}
      <div className="card p-4 sm:p-5">
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.12em] text-muted"><Filter className="h-3.5 w-3.5" /> Filters</div>
          <div>
            <label className="label" htmlFor="ov-date">Day</label>
            <input id="ov-date" type="date" className="input" value={date} onChange={(e) => { setDate(e.target.value); if (e.target.value > to) setTo(e.target.value); }} />
          </div>
          <div>
            <label className="label" htmlFor="ov-from">Range from</label>
            <input id="ov-from" type="date" className="input" value={from} max={to} onChange={(e) => setFrom(e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="ov-to">Range to</label>
            <input id="ov-to" type="date" className="input" value={to} min={from} onChange={(e) => setTo(e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="ov-role">Role</label>
            <select id="ov-role" className="input" value={role} onChange={(e) => setRole(e.target.value)}>
              <option value="student">Students</option>
              <option value="staff">Staff</option>
              <option value="mentor">Mentors</option>
              <option value="hr">HR</option>
              <option value="all">All active users</option>
            </select>
          </div>
          <div>
            <label className="label" htmlFor="ov-bootcamp">Bootcamp</label>
            <select id="ov-bootcamp" className="input" value={bootcampId} onChange={(e) => { setBootcampId(e.target.value); setBatchId(""); }}>
              <option value="">All bootcamps</option>
              {(options.bootcamps || []).map((b: any) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="ov-batch">Batch</label>
            <select id="ov-batch" className="input" value={batchId} onChange={(e) => setBatchId(e.target.value)}>
              <option value="">All batches</option>
              {filteredBatches.map((b: any) => <option key={b.id} value={b.id}>{b.name} ({b.code})</option>)}
            </select>
          </div>
          <button onClick={load} className="btn btn-secondary btn-sm" type="button"><RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh</button>
        </div>
        {error && <p role="alert" className="mt-3 rounded-xl bg-[#DC4545]/10 px-3 py-2 text-sm text-[#B42323]">{error}</p>}
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5">
        {cards.map((c) => (
          <div key={c.label} className="card flex flex-col p-4 transition hover:-translate-y-0.5 hover:shadow-[var(--shadow-hover)]">
            <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${c.tone}`}><c.icon className="h-4.5 w-4.5" /></span>
            <p className="mt-3 font-display text-[1.7rem] font-extrabold leading-none tracking-tight text-primary">{c.value}{c.suffix || ""}</p>
            <p className="mt-1.5 text-[11.5px] font-semibold text-muted">{c.label}</p>
          </div>
        ))}
      </div>
      <p className="text-xs text-muted">Showing <strong className="text-primary">{date}</strong> in {data?.timezone || "Asia/Karachi"} · range {data?.range?.from} → {data?.range?.to}. Every number is computed from database records.</p>

      {/* Trend + calendar */}
      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div className="card p-5 sm:p-6">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-[16px] font-bold text-primary">Attendance trend</h3>
              <p className="text-xs text-muted">Daily present, late and absent counts for the selected range.</p>
            </div>
          </div>
          <div className="h-64">
            {(data?.trend || []).length === 0 ? <div className="flex h-full items-center justify-center text-sm text-muted">No attendance data in this range yet.</div> : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.trend} margin={{ top: 6, right: 8, left: -18, bottom: 0 }}>
                  <defs>
                    <linearGradient id="gPresent" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#16A36A" stopOpacity={0.35} /><stop offset="100%" stopColor="#16A36A" stopOpacity={0.02} /></linearGradient>
                    <linearGradient id="gLate" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#F5C45E" stopOpacity={0.35} /><stop offset="100%" stopColor="#F5C45E" stopOpacity={0.02} /></linearGradient>
                    <linearGradient id="gAbsent" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#DC4545" stopOpacity={0.28} /><stop offset="100%" stopColor="#DC4545" stopOpacity={0.02} /></linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
                  <XAxis dataKey="date" tickFormatter={(v) => String(v).slice(5)} tick={{ fontSize: 11, fill: "var(--color-muted)" }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "var(--color-muted)" }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={{ background: "var(--color-card)", border: "1px solid var(--color-border)", borderRadius: 12, fontSize: 12 }} />
                  <Area type="monotone" dataKey="present" stroke="#16A36A" fill="url(#gPresent)" strokeWidth={2} name="Present" />
                  <Area type="monotone" dataKey="late" stroke="#F5C45E" fill="url(#gLate)" strokeWidth={2} name="Late" />
                  <Area type="monotone" dataKey="absent" stroke="#DC4545" fill="url(#gAbsent)" strokeWidth={2} name="Absent" />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
          <div className="mt-2 flex flex-wrap justify-center gap-4 text-xs text-muted">
            <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[#16A36A]" /> Present</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[#F5C45E]" /> Late</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[#DC4545]" /> Absent</span>
          </div>
        </div>

        <div className="card p-5 sm:p-6">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="font-display text-[16px] font-bold text-primary">Attendance calendar</h3>
              <p className="text-xs text-muted">Click a day to open its KPIs.</p>
            </div>
            <div className="flex items-center gap-1">
              <button className="rounded-lg p-1.5 text-muted hover:bg-light-blue hover:text-primary" onClick={() => shiftMonth(-1)} aria-label="Previous month"><ChevronLeft className="h-4 w-4" /></button>
              <span className="px-2 text-xs font-bold text-primary">{new Date(`${monthCursor}-01T12:00:00Z`).toLocaleDateString("en-GB", { month: "short", year: "numeric" })}</span>
              <button className="rounded-lg p-1.5 text-muted hover:bg-light-blue hover:text-primary" onClick={() => shiftMonth(1)} aria-label="Next month"><ChevronRight className="h-4 w-4" /></button>
            </div>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-bold uppercase tracking-wide text-muted">
            {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => <span key={i} className="py-1">{d}</span>)}
          </div>
          <div className="mt-1 grid grid-cols-7 gap-1">
            {monthDays.map((cell, i) => (
              <button
                key={i}
                type="button"
                disabled={!cell.key}
                onClick={() => { if (cell.key) setDate(cell.key); }}
                className={`flex aspect-square flex-col items-center justify-center rounded-xl border text-xs font-semibold transition ${cell.key ? dayCellClass(cell.key) : "border-transparent"} ${cell.key === date ? "ring-2 ring-[#08745B] ring-offset-1" : ""} ${cell.key ? "hover:brightness-95" : ""}`}
                title={cell.key ? `${cell.key}: ${(calendar[cell.key]?.present || 0) + (calendar[cell.key]?.late || 0)} attended` : ""}
              >
                {cell.day}
                {cell.key && calendar[cell.key] && (
                  <span className="text-[9px] font-bold text-muted">{(calendar[cell.key].present || 0) + (calendar[cell.key].late || 0) + (calendar[cell.key].halfDay || 0)}</span>
                )}
              </button>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap gap-3 text-[10.5px] text-muted">
            <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-[#16A36A]/30" /> High (80%+)</span>
            <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-[#F5C45E]/40" /> Medium</span>
            <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-[#DC4545]/30" /> Low (&lt;50%)</span>
          </div>
        </div>
      </div>

      {/* Batch performance */}
      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-5 sm:px-6">
          <div className="flex items-center gap-2.5">
            <span className="icon-tile h-10 w-10 rounded-xl"><CalendarCheck className="h-5 w-5" /></span>
            <div>
              <h3 className="font-display text-[16px] font-bold text-primary">Batch performance</h3>
              <p className="text-xs text-muted">Attendance rate by batch for {data?.range?.from} → {data?.range?.to}.</p>
            </div>
          </div>
          {onOpenManual && <button className="btn btn-secondary btn-sm" onClick={onOpenManual}>Open manual attendance</button>}
        </div>
        <div className="p-5 sm:p-6">
          {(data?.performance || []).length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted">No batch attendance records in this range yet.</div>
          ) : (
            <div className="space-y-3">
              {data.performance.map((b: any) => (
                <div key={b.batchId} className="rounded-2xl border border-border bg-bg/40 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-primary">{b.name} {b.code && <span className="font-normal text-muted">· {b.code}</span>}</p>
                      <p className="mt-0.5 text-xs text-muted">Present {b.present} · Late {b.late} · Leave {b.leave} · Half day {b.halfDay} · Absent {b.absent} · Records {b.total}</p>
                    </div>
                    <span className="font-display text-lg font-extrabold text-primary">{b.rate}%</span>
                  </div>
                  <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-light-blue">
                    <div className="h-full rounded-full bg-gradient-to-r from-[#075B49] to-[#08745B] transition-all" style={{ width: `${Math.min(100, b.rate)}%` }} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
