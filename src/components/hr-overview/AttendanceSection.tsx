"use client";
import Link from "next/link";
import {
  Area, Bar, BarChart, CartesianGrid, Cell, ComposedChart, Legend, Line,
  Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { CalendarCheck, Clock3, Loader2, Percent, UserCheck, UserX } from "@/components/icons";
import { Reveal } from "@/components/motion/Reveal";
import {
  arr, EmptyState, fmtPct, fmtTime, focusCls, hasNum, num, PALETTE, pct, SectionHeader, StatCard, StatusPill, str,
  type OverviewData,
} from "./shared";

export type RangeKey = "today" | "7d" | "30d" | "custom";
const RANGES: Array<{ key: RangeKey; label: string }> = [
  { key: "today", label: "Today" },
  { key: "7d", label: "Last 7 Days" },
  { key: "30d", label: "Last 30 Days" },
  { key: "custom", label: "Custom" },
];

const tooltipStyle = {
  background: "#FFFFFF", border: `1px solid ${PALETTE.border}`, borderRadius: 14,
  fontSize: 12, color: PALETTE.charcoal, boxShadow: "0 18px 40px -20px rgba(7,84,67,0.45)",
} as const;
const tick = { fontSize: 11, fill: PALETTE.secondary } as const;

export function AttendanceSection({
  attendance, range, onRange, from, to, onFrom, onTo, refreshing,
}: {
  attendance: OverviewData["attendance"];
  range: RangeKey;
  onRange: (r: RangeKey) => void;
  from: string; to: string;
  onFrom: (v: string) => void; onTo: (v: string) => void;
  refreshing: boolean;
}) {
  const a = attendance ?? {};
  const present = num(a.present), absent = num(a.absent), late = num(a.late), leave = num(a.leave);
  // API rate is present+late over present+late+absent (leave excluded);
  // it reports 0 when there is no data, so show "—" instead of a fake 0%.
  const denom = present + absent + late;
  const rate = denom > 0
    ? pct(a.rate) ?? Math.round(((present + late) / denom) * 1000) / 10
    : null;

  const trend = arr(a.trend).map((t) => ({
    label: str(t.label, "—"), Present: num(t.present), Absent: num(t.absent), Late: num(t.late),
  }));
  const trendHasData = trend.some((t) => t.Present + t.Absent + t.Late > 0);

  const donut = [
    { name: "Present", value: present, color: PALETTE.primary },
    { name: "Absent", value: absent, color: PALETTE.danger },
    { name: "Late", value: late, color: PALETTE.gold },
    { name: "On leave", value: leave, color: PALETTE.secondary },
  ].filter((d) => d.value > 0);

  const byBootcamp = arr(a.byBootcamp).map((b) => ({
    name: str(b.name, "Unnamed bootcamp"), Present: num(b.present), Absent: num(b.absent), Late: num(b.late),
    rate: num(b.present) + num(b.absent) + num(b.late) > 0 ? pct(b.rate) : null,
  }));
  const checkIns = arr(a.recentCheckIns).slice(0, 8);
  const rangeLabel = RANGES.find((r) => r.key === range)?.label ?? "Selected range";

  const dateInputCls =
    `rounded-full border border-[#E4EAE5] bg-white px-3 py-1.5 text-xs font-semibold text-[#26342F] dark:border-white/10 dark:bg-white/5 dark:text-[#EDF6F0] ${focusCls}`;

  return (
    <section aria-label="Attendance intelligence" aria-busy={refreshing}>
      <SectionHeader
        eyebrow="Attendance"
        title="Attendance Intelligence"
        subtitle="Understand daily participation and attendance trends."
        href="/hr/attendance"
        hrefLabel="Open attendance"
      />

      <div className="mb-5 flex flex-wrap items-center gap-2">
        <div role="group" aria-label="Attendance date range" className="flex flex-wrap gap-1.5 rounded-full border border-[#E4EAE5] bg-[#EDF6F0] p-1.5 dark:border-white/10 dark:bg-white/[0.04]">
          {RANGES.map((r) => (
            <button
              key={r.key}
              type="button"
              aria-pressed={range === r.key}
              onClick={() => onRange(r.key)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${focusCls} ${
                range === r.key
                  ? "bg-[#075443] text-white shadow-[0_10px_22px_-10px_rgba(7,84,67,0.8)]"
                  : "text-[#74817B] hover:bg-white hover:text-[#075443] dark:text-[#A9BDB2] dark:hover:bg-white/10 dark:hover:text-[#EDF6F0]"
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>
        {range === "custom" && (
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1.5 text-xs font-semibold text-[#74817B] dark:text-[#A9BDB2]">
              From
              <input type="date" value={from} max={to || undefined} onChange={(e) => onFrom(e.target.value)} className={dateInputCls} aria-label="Custom range start date" />
            </label>
            <label className="flex items-center gap-1.5 text-xs font-semibold text-[#74817B] dark:text-[#A9BDB2]">
              To
              <input type="date" value={to} min={from || undefined} onChange={(e) => onTo(e.target.value)} className={dateInputCls} aria-label="Custom range end date" />
            </label>
            {(!from || !to) && <span className="text-xs text-[#74817B] dark:text-[#A9BDB2]">Pick both dates to load this range.</span>}
          </div>
        )}
        {refreshing && (
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#087A60] dark:text-[#F2D58A]" role="status">
            <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" /> Updating…
          </span>
        )}
      </div>

      <div className={`transition-opacity duration-300 ${refreshing ? "pointer-events-none opacity-60" : ""}`}>
        <div className="grid grid-cols-2 gap-3.5 sm:gap-4 xl:grid-cols-5">
          <StatCard label="Present" value={hasNum(a.present) ? present : null} caption={rangeLabel} icon={UserCheck} href="/hr/attendance" accent="emerald" />
          <StatCard label="Absent" value={hasNum(a.absent) ? absent : null} caption={rangeLabel} icon={UserX} href="/hr/attendance" accent="danger" />
          <StatCard label="Late" value={hasNum(a.late) ? late : null} caption={rangeLabel} icon={Clock3} href="/hr/attendance" accent="gold" />
          <StatCard label="On Leave" value={hasNum(a.leave) ? leave : null} caption={rangeLabel} icon={CalendarCheck} href="/hr/attendance" accent="mint" />
          <div className="col-span-2 xl:col-span-1">
            <StatCard label="Attendance Rate" value={rate === null ? null : Math.round(rate)} suffix="%" caption="Present and late share" icon={Percent} href="/hr/attendance" accent="emerald" />
          </div>
        </div>

        <div className="mt-4 grid gap-4 lg:grid-cols-3">
          <Reveal className="lg:col-span-2">
            <div className="h-full rounded-3xl border border-[#E4EAE5] bg-white p-5 shadow-[0_18px_45px_-28px_rgba(7,84,67,0.35)] dark:border-white/10 dark:bg-[#0C241C] sm:p-6">
              <h3 className="font-display text-[15px] font-bold text-[#26342F] dark:text-[#EDF6F0]">Participation trend</h3>
              <p className="mb-4 text-xs text-[#74817B] dark:text-[#A9BDB2]">{rangeLabel} · present, absent and late</p>
              <div className="h-64 min-w-0" role="img" aria-label={`Attendance trend chart for ${rangeLabel}: ${present} present, ${absent} absent, ${late} late.`}>
                {trend.length === 0 || !trendHasData ? (
                  <EmptyState title="No attendance trend yet" hint="Trend data will appear here once attendance is recorded in this range." />
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={trend} margin={{ top: 6, right: 8, left: -16, bottom: 0 }}>
                      <defs>
                        <linearGradient id="hrPresentFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor={PALETTE.primary} stopOpacity={0.35} />
                          <stop offset="100%" stopColor={PALETTE.primary} stopOpacity={0.03} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid stroke={PALETTE.border} strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="label" tick={tick} axisLine={false} tickLine={false} minTickGap={24} />
                      <YAxis allowDecimals={false} tick={tick} axisLine={false} tickLine={false} />
                      <Tooltip contentStyle={tooltipStyle} />
                      <Legend wrapperStyle={{ fontSize: 12 }} iconType="circle" />
                      <Area type="monotone" dataKey="Present" stroke={PALETTE.primary} strokeWidth={2.5} fill="url(#hrPresentFill)" />
                      <Line type="monotone" dataKey="Absent" stroke={PALETTE.danger} strokeWidth={2} dot={false} />
                      <Line type="monotone" dataKey="Late" stroke={PALETTE.gold} strokeWidth={2} dot={false} />
                    </ComposedChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>
          </Reveal>

          <Reveal delay={0.06}>
            <div className="flex h-full flex-col rounded-3xl border border-[#E4EAE5] bg-white p-5 shadow-[0_18px_45px_-28px_rgba(7,84,67,0.35)] dark:border-white/10 dark:bg-[#0C241C] sm:p-6">
              <h3 className="font-display text-[15px] font-bold text-[#26342F] dark:text-[#EDF6F0]">Attendance mix</h3>
              <p className="text-xs text-[#74817B] dark:text-[#A9BDB2]">{rangeLabel} · rate {fmtPct(rate)}</p>
              {donut.length === 0 ? (
                <div className="flex flex-1 items-center py-6"><div className="w-full"><EmptyState title="No attendance recorded" hint="Nothing has been marked in this range yet." /></div></div>
              ) : (
                <>
                  <div className="relative mx-auto h-52 w-full max-w-[240px]" role="img" aria-label={`Attendance mix: ${donut.map((d) => `${d.name} ${d.value}`).join(", ")}.`}>
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={donut} dataKey="value" nameKey="name" innerRadius={62} outerRadius={88} paddingAngle={3} strokeWidth={2}>
                          {donut.map((d) => <Cell key={d.name} fill={d.color} stroke="#FFFFFF" />)}
                        </Pie>
                        <Tooltip contentStyle={tooltipStyle} />
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                      <span className="font-display text-2xl font-extrabold text-[#26342F] dark:text-[#EDF6F0]">{fmtPct(rate)}</span>
                      <span className="text-[11px] font-semibold text-[#74817B] dark:text-[#A9BDB2]">attendance rate</span>
                    </div>
                  </div>
                  <ul className="mt-2 space-y-1.5">
                    {[
                      { name: "Present", value: present, color: PALETTE.primary },
                      { name: "Absent", value: absent, color: PALETTE.danger },
                      { name: "Late", value: late, color: PALETTE.gold },
                      { name: "On leave", value: leave, color: PALETTE.secondary },
                    ].map((d) => (
                      <li key={d.name} className="flex items-center gap-2 text-[13px]">
                        <span className="h-2.5 w-2.5 rounded-full" style={{ background: d.color }} aria-hidden="true" />
                        <span className="flex-1 text-[#74817B] dark:text-[#A9BDB2]">{d.name}</span>
                        <span className="font-bold tabular-nums text-[#26342F] dark:text-[#EDF6F0]">{d.value.toLocaleString()}</span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          </Reveal>
        </div>

        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <Reveal>
            <div className="h-full rounded-3xl border border-[#E4EAE5] bg-white p-5 shadow-[0_18px_45px_-28px_rgba(7,84,67,0.35)] dark:border-white/10 dark:bg-[#0C241C] sm:p-6">
              <h3 className="font-display text-[15px] font-bold text-[#26342F] dark:text-[#EDF6F0]">Attendance by bootcamp</h3>
              <p className="mb-4 text-xs text-[#74817B] dark:text-[#A9BDB2]">{rangeLabel} · present, absent and late per program</p>
              {byBootcamp.length === 0 ? (
                <EmptyState title="No bootcamp attendance yet" hint="Per-bootcamp attendance will appear once check-ins are recorded." />
              ) : (
                <>
                  <div style={{ height: Math.max(160, byBootcamp.length * 44) }} className="min-w-0" role="img" aria-label={`Attendance by bootcamp: ${byBootcamp.map((b) => `${b.name} ${b.Present} present, ${b.Absent} absent, ${b.Late} late`).join("; ")}.`}>
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={byBootcamp} layout="vertical" margin={{ top: 0, right: 12, left: 8, bottom: 0 }}>
                        <CartesianGrid stroke={PALETTE.border} strokeDasharray="3 3" horizontal={false} />
                        <XAxis type="number" allowDecimals={false} tick={tick} axisLine={false} tickLine={false} />
                        <YAxis
                          type="category" dataKey="name" width={118} tick={tick} axisLine={false} tickLine={false}
                          tickFormatter={(v: string) => (v.length > 18 ? `${v.slice(0, 17)}…` : v)}
                        />
                        <Tooltip contentStyle={tooltipStyle} cursor={{ fill: PALETTE.paleMint }} />
                        <Legend wrapperStyle={{ fontSize: 12 }} iconType="circle" />
                        <Bar dataKey="Present" stackId="att" fill={PALETTE.primary} radius={[0, 0, 0, 0]} maxBarSize={22} />
                        <Bar dataKey="Late" stackId="att" fill={PALETTE.gold} maxBarSize={22} />
                        <Bar dataKey="Absent" stackId="att" fill={PALETTE.danger} radius={[0, 6, 6, 0]} maxBarSize={22} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                  <ul className="mt-3 space-y-1 border-t border-[#E4EAE5] pt-3 dark:border-white/10">
                    {byBootcamp.map((b) => (
                      <li key={b.name} className="flex items-center justify-between gap-3 text-[13px]">
                        <span className="min-w-0 truncate font-semibold text-[#26342F] dark:text-[#EDF6F0]">{b.name}</span>
                        <span className="shrink-0 text-[#74817B] dark:text-[#A9BDB2]">
                          {b.Present} present · {b.Absent} absent · {b.Late} late{b.rate !== null ? <> · <span className="font-bold text-[#087A60] dark:text-[#F2D58A]">{fmtPct(b.rate)}</span></> : null}
                        </span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          </Reveal>

          <Reveal delay={0.06}>
            <div className="h-full rounded-3xl border border-[#E4EAE5] bg-white p-5 shadow-[0_18px_45px_-28px_rgba(7,84,67,0.35)] dark:border-white/10 dark:bg-[#0C241C] sm:p-6">
              <div className="mb-3 flex items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-[15px] font-bold text-[#26342F] dark:text-[#EDF6F0]">Recent check-ins</h3>
                  <p className="text-xs text-[#74817B] dark:text-[#A9BDB2]">Latest arrivals · Karachi time</p>
                </div>
                <Link href="/hr/attendance?tab=qr-display" className={`shrink-0 rounded-full bg-[#EDF6F0] px-3 py-1.5 text-xs font-bold text-[#075443] transition hover:bg-[#DDEFE7] dark:bg-white/5 dark:text-[#DDEFE7] ${focusCls}`}>
                  Scan QR
                </Link>
              </div>
              {checkIns.length === 0 ? (
                <EmptyState title="No check-ins yet" hint="Recent check-ins will appear here as people arrive." />
              ) : (
                <ul className="divide-y divide-[#E4EAE5]/70 dark:divide-white/[0.06]">
                  {checkIns.map((c, i) => (
                    <li key={str(c.id, String(i))} className="flex items-center gap-3 py-2.5">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#DDEFE7] text-[#075443] dark:bg-[#087A60]/25 dark:text-[#DDEFE7]" aria-hidden="true">
                        <UserCheck className="h-4 w-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold text-[#26342F] dark:text-[#EDF6F0]">{str(c.name, "Unknown user")}</p>
                        <p className="truncate text-xs text-[#74817B] dark:text-[#A9BDB2]">
                          {[str(c.role), str(c.bootcamp), str(c.batch)].filter(Boolean).join(" · ") || "—"}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-[13px] font-bold tabular-nums text-[#26342F] dark:text-[#EDF6F0]">
                          {fmtTime(c.checkInAt)}{c.checkOutAt ? <span className="font-semibold text-[#74817B] dark:text-[#A9BDB2]"> → {fmtTime(c.checkOutAt)}</span> : null}
                        </p>
                        {str(c.status) && <StatusPill status={c.status} />}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
