"use client";
/**
 * EnterpriseAttendance — HR attendance command center (14 sections).
 *
 * Data contract (backend workstream): GET /api/attendance/enterprise?section=<name>
 * with sections overview | live | exceptions | policies | holidays | leave |
 * analytics | security | devices. Mutations POST to the same route with
 * { action, ...payload }: createPolicy, updateException, createHoliday,
 * deleteHoliday, reviewLeave, createDevice, revokeDevice.
 * Responses are read defensively (json.data wrapper, several list keys) so a
 * section that returns empty/partial data renders an honest empty state
 * instead of crashing or showing invented numbers. Existing surfaces
 * (QR display, manual, history, corrections, policy panel, reports) and
 * existing APIs (/api/campuses, /api/attendance/settings, /api/notifications,
 * /api/batches, /api/bootcamps) are reused as-is.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity, AlertTriangle, Ban, BarChart3, Bell, Building2, CalendarCheck, CalendarDays,
  CheckCircle2, ClipboardCheck, Clock, Clock3, Download, Fingerprint, GraduationCap, History,
  Hourglass, Info, Layers, LayoutDashboard, Loader2, LogIn, LogOut, MapPin, Palmtree, Percent,
  Plus, Printer, QrCode, RefreshCw, Save, Search, Settings2, Shield, Smartphone, Trash2,
  UserCheck, UserX, Users, WifiOff, Wrench, XCircle,
} from "@/components/icons";
import { useToast } from "@/components/ui/Toast";
import { HrAttendanceOverview } from "@/components/HrAttendanceOverview";
import { HrQrCommandCenter } from "@/components/HrQrCommandCenter";
import { ManualAttendance } from "@/components/ManualAttendance";
import { HrAttendanceHistory } from "@/components/HrAttendanceHistory";
import { CorrectionRequests } from "@/components/CorrectionRequests";
import { AttendancePolicyPanel } from "@/components/AttendancePolicyPanel";
import { HrAttendanceReports } from "@/components/HrAttendanceReports";
export type EnterpriseSection =
  | "overview" | "qr" | "live" | "manual" | "history" | "corrections" | "policies"
  | "campus" | "shifts" | "holidays" | "notifications" | "analytics" | "security" | "devices";
const SECTIONS: { key: EnterpriseSection; label: string; icon: any }[] = [
  { key: "overview", label: "Overview", icon: LayoutDashboard },
  { key: "qr", label: "QR Command Center", icon: QrCode },
  { key: "live", label: "Live Attendance", icon: Activity },
  { key: "manual", label: "Manual Attendance", icon: ClipboardCheck },
  { key: "history", label: "Attendance History", icon: History },
  { key: "corrections", label: "Corrections & Exceptions", icon: Wrench },
  { key: "policies", label: "Attendance Policies", icon: Settings2 },
  { key: "campus", label: "Campus & GPS", icon: MapPin },
  { key: "shifts", label: "Shift Management", icon: Clock },
  { key: "holidays", label: "Holidays & Calendar", icon: CalendarDays },
  { key: "notifications", label: "Notifications", icon: Bell },
  { key: "analytics", label: "Analytics & Reports", icon: BarChart3 },
  { key: "security", label: "Security & Scan Logs", icon: Shield },
  { key: "devices", label: "Device & Session Management", icon: Smartphone },
];

/* ------------------------------ data helpers ------------------------------ */
async function getJson(url: string): Promise<any> {
  const res = await fetch(url, { credentials: "include" });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || `Request failed (${res.status})`);
  return json.data ?? json;
}
function entGet(section: string, params: Record<string, string> = {}): Promise<any> {
  const q = new URLSearchParams({ section, ...params });
  return getJson(`/api/attendance/enterprise?${q.toString()}`);
}
async function entPost(action: string, payload: Record<string, any> = {}): Promise<any> {
  const res = await fetch("/api/attendance/enterprise", {
    method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include",
    body: JSON.stringify({ action, ...payload }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || `Request failed (${res.status})`);
  return json.data ?? json;
}
/** First array found under any of `keys` (or the payload itself). */
function rows(data: any, ...keys: string[]): any[] {
  if (Array.isArray(data)) return data;
  for (const k of keys) if (Array.isArray(data?.[k])) return data[k];
  return [];
}
const idOf = (r: any) => String(r?._id ?? r?.id ?? r?.reference ?? "");
const pick = (r: any, ...keys: string[]) => { for (const k of keys) if (r?.[k] !== undefined && r?.[k] !== null && r?.[k] !== "") return r[k]; return undefined; };
const num = (v: any) => (typeof v === "number" && Number.isFinite(v) ? v : v != null && v !== "" && Number.isFinite(Number(v)) ? Number(v) : undefined);
const fmtNum = (v: any) => { const n = num(v); return n === undefined ? "—" : n.toLocaleString(); };
const title = (v: any) => String(v ?? "—").replace(/[_-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
function fmtTime(v: any): string {
  if (!v) return "—";
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? String(v) : d.toLocaleString([], { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}
function fmtDate(v: any): string {
  if (!v) return "—";
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? String(v).slice(0, 10) : d.toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" });
}
function fmtDuration(r: any): string {
  const mins = num(pick(r, "durationMinutes", "workedMinutes", "minutes"));
  if (mins !== undefined) return `${Math.floor(mins / 60)}h ${Math.round(mins % 60)}m`;
  if (r?.duration) return String(r.duration);
  const inAt = pick(r, "checkInAt", "checkedInAt"), outAt = pick(r, "checkOutAt", "checkedOutAt");
  if (inAt && outAt) { const m = Math.round((new Date(outAt).getTime() - new Date(inAt).getTime()) / 60000); if (m >= 0) return `${Math.floor(m / 60)}h ${m % 60}m`; }
  return "—";
}
const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
/** Load-on-mount/dep-change helper with honest loading + error states. */
function useLoader<T>(loader: () => Promise<T>, deps: any[]) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const loaderRef = useRef(loader);
  useEffect(() => { loaderRef.current = loader; });
  const reload = useCallback(async () => {
    setLoading(true); setError("");
    try { setData(await loaderRef.current()); }
    catch (e: any) { setError(e?.message || "Could not load this section."); }
    setLoading(false);
  }, []);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { reload(); }, [reload, ...deps]);
  return { data, loading, error, reload, setData };
}

/* ------------------------------- UI pieces -------------------------------- */
function SectionHead({ icon: Icon, title: t, sub, action }: { icon: any; title: string; sub?: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="flex items-center gap-2.5">
        <span className="icon-tile h-10 w-10 shrink-0 rounded-xl"><Icon className="h-5 w-5" /></span>
        <div>
          <h3 className="font-display text-[16px] font-bold text-primary">{t}</h3>
          {sub && <p className="text-xs text-muted">{sub}</p>}
        </div>
      </div>
      {action}
    </div>
  );
}
const Skeleton = ({ h = "h-44" }: { h?: string }) => <div className={`skeleton ${h} w-full`} aria-label="Loading" />;
function ErrorBox({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#DC4545]/30 bg-[#DC4545]/8 px-4 py-3 text-sm text-[#B42323]" role="alert">
      <span className="inline-flex items-center gap-2"><AlertTriangle className="h-4 w-4 shrink-0" /> {message}</span>
      <button type="button" onClick={onRetry} className="btn btn-secondary btn-sm"><RefreshCw className="h-3.5 w-3.5" /> Retry</button>
    </div>
  );
}
const Empty = ({ text }: { text: string }) => (
  <div className="rounded-2xl border border-dashed border-border bg-card/60 px-4 py-8 text-center text-sm text-muted">{text}</div>
);
function StatusBadge({ value }: { value: any }) {
  const v = String(value ?? "").toLowerCase();
  const tone = /present|approved|active|checked.?in|on.?time|resolved|success|complete/.test(v)
    ? "bg-[#16A36A]/12 text-[#08745B]"
    : /late|pending|missing|warning|half/.test(v)
      ? "bg-[#F5C45E]/20 text-[#96600F]"
      : /absent|rejected|revoked|denied|failed|expired/.test(v)
        ? "bg-[#DC4545]/12 text-[#B42323]"
        : "bg-[#075B49]/10 text-[#075B49]";
  return <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${tone}`}>{title(value)}</span>;
}
function Bars({ items, valueLabel }: { items: { label: string; value: number; hint?: string }[]; valueLabel?: string }) {
  if (!items.length) return <Empty text="No data returned for this breakdown yet." />;
  const max = Math.max(...items.map((i) => i.value), 1);
  return (
    <div className="space-y-2.5">
      {items.map((i) => (
        <div key={i.label} className="grid grid-cols-[minmax(0,9rem)_1fr_auto] items-center gap-3 text-sm">
          <span className="truncate font-medium text-primary" title={i.label}>{i.label}</span>
          <span className="h-2.5 overflow-hidden rounded-full bg-[#075B49]/10">
            <span className="block h-full rounded-full bg-gradient-to-r from-[#075B49] to-[#16A36A]" style={{ width: `${Math.max(2, (i.value / max) * 100)}%` }} />
          </span>
          <span className="whitespace-nowrap text-xs font-semibold text-muted">{i.value.toLocaleString()}{valueLabel ? ` ${valueLabel}` : ""}{i.hint ? ` · ${i.hint}` : ""}</span>
        </div>
      ))}
    </div>
  );
}
const Field = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <label className="block"><span className="label">{label}</span>{children}</label>
);

/* -------------------------------- Overview -------------------------------- */
type LiveSeed = { role: string; status: string; action: string; search: string };
const EMPTY_SEED: LiveSeed = { role: "", status: "", action: "", search: "" };
type Preset = "today" | "yesterday" | "week" | "month" | "custom";
function presetRange(preset: Preset, custom: { from: string; to: string }) {
  const now = new Date(); const today = isoDay(now);
  if (preset === "today") return { from: today, to: today };
  if (preset === "yesterday") { const d = new Date(now); d.setDate(d.getDate() - 1); return { from: isoDay(d), to: isoDay(d) }; }
  if (preset === "week") { const d = new Date(now); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return { from: isoDay(d), to: today }; }
  if (preset === "month") return { from: `${today.slice(0, 8)}01`, to: today };
  return custom;
}
function OverviewSection({ go, onOpenManual }: { go: (s: EnterpriseSection, seed?: Partial<LiveSeed>, hint?: string) => void; onOpenManual: () => void }) {
  const today = isoDay(new Date());
  const [preset, setPreset] = useState<Preset>("today");
  const [custom, setCustom] = useState({ from: today, to: today });
  const range = presetRange(preset, custom);
  const { data, loading, error, reload } = useLoader(
    () => entGet("overview", { preset, from: range.from, to: range.to }),
    [preset, range.from, range.to],
  );
  const k: any = data?.overview ?? data?.kpis ?? data ?? {};
  const rate = num(k.completionRate);
  const cards: { key: string; label: string; icon: any; tone: string; suffix?: string; onClick: () => void }[] = [
    { key: "totalStudents", label: "Total students", icon: Users, tone: "bg-[#075B49]/10 text-[#075B49]", onClick: () => go("live", { role: "student" }) },
    { key: "presentStudents", label: "Present students", icon: UserCheck, tone: "bg-[#16A36A]/12 text-[#16A36A]", onClick: () => go("live", { role: "student", status: "present" }) },
    { key: "absentStudents", label: "Absent students", icon: UserX, tone: "bg-[#DC4545]/12 text-[#DC4545]", onClick: () => go("history", undefined, "Showing attendance history — use the status filter inside to see absent students for the selected dates.") },
    { key: "lateStudents", label: "Late students", icon: Clock3, tone: "bg-[#F5C45E]/18 text-[#96600F]", onClick: () => go("live", { role: "student", status: "late" }) },
    { key: "onTimeStudents", label: "On-time students", icon: CheckCircle2, tone: "bg-[#16A36A]/12 text-[#08745B]", onClick: () => go("live", { role: "student", status: "on-time" }) },
    { key: "missingCheckout", label: "Missing check-out", icon: Hourglass, tone: "bg-[#F5C45E]/18 text-[#96600F]", onClick: () => go("live", { status: "missing" }) },
    { key: "presentMentors", label: "Present mentors", icon: GraduationCap, tone: "bg-[#075B49]/10 text-[#075B49]", onClick: () => go("live", { role: "mentor" }) },
    { key: "presentStaff", label: "Present staff", icon: Users, tone: "bg-[#075B49]/10 text-[#075B49]", onClick: () => go("live", { role: "staff" }) },
    { key: "totalCheckIns", label: "Total check-ins", icon: LogIn, tone: "bg-[#16A36A]/12 text-[#08745B]", onClick: () => go("live", { action: "check-in" }) },
    { key: "totalCheckOuts", label: "Total check-outs", icon: LogOut, tone: "bg-[#075B49]/10 text-[#075B49]", onClick: () => go("live", { action: "check-out" }) },
    { key: "activeQrSessions", label: "Active QR sessions", icon: QrCode, tone: "bg-[#E5B94F]/20 text-[#96600F]", onClick: () => go("devices") },
    { key: "rejectedScans", label: "Rejected scans", icon: Ban, tone: "bg-[#DC4545]/12 text-[#DC4545]", onClick: () => go("security") },
    { key: "pendingCorrections", label: "Pending corrections", icon: Wrench, tone: "bg-[#F5C45E]/18 text-[#96600F]", onClick: () => go("corrections") },
    { key: "completionRate", label: "Completion rate", icon: Percent, tone: "bg-[#16A36A]/12 text-[#16A36A]", suffix: "%", onClick: () => go("analytics") },
  ];
  const optional = [
    { key: "notYetExpected", label: "Not yet expected", icon: Clock },
    { key: "leave", label: "On leave", icon: Palmtree },
    { key: "onLeave", label: "On leave", icon: Palmtree },
    { key: "excused", label: "Excused", icon: Info },
  ].filter((c, i, arr) => k[c.key] !== undefined && arr.findIndex((x) => x.label === c.label) === i);
  return (
    <div className="space-y-5">
      <div className="card p-5 sm:p-6">
        <SectionHead icon={LayoutDashboard} title="Attendance overview"
          sub={`Real records for ${fmtDate(range.from)}${range.to !== range.from ? ` – ${fmtDate(range.to)}` : ""}. Select any card to open the matching list.`}
          action={<button type="button" onClick={reload} className="btn btn-secondary btn-sm"><RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh</button>} />
        <div className="mt-4 flex flex-wrap items-end gap-2" role="group" aria-label="Date range">
          {([["today", "Today"], ["yesterday", "Yesterday"], ["week", "This Week"], ["month", "This Month"], ["custom", "Custom"]] as [Preset, string][]).map(([p, label]) => (
            <button key={p} type="button" aria-pressed={preset === p} onClick={() => setPreset(p)}
              className={`rounded-full px-3.5 py-1.5 text-sm font-semibold transition ${preset === p ? "bg-[#075B49] text-white shadow" : "bg-[#075B49]/8 text-[#075B49] hover:bg-[#075B49]/15"}`}>{label}</button>
          ))}
          {preset === "custom" && (
            <span className="flex flex-wrap items-center gap-2">
              <input type="date" aria-label="From date" className="input !w-auto" value={custom.from} max={custom.to} onChange={(e) => setCustom((c) => ({ ...c, from: e.target.value }))} />
              <span className="text-muted">to</span>
              <input type="date" aria-label="To date" className="input !w-auto" value={custom.to} min={custom.from} onChange={(e) => setCustom((c) => ({ ...c, to: e.target.value }))} />
            </span>
          )}
        </div>
        <div className="mt-5">
          {loading && !data ? <Skeleton h="h-56" /> : error ? <ErrorBox message={error} onRetry={reload} /> : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
              {cards.map((c) => (
                <button key={c.key} type="button" onClick={c.onClick}
                  className="rounded-2xl border border-border bg-card p-4 text-left transition hover:-translate-y-0.5 hover:border-[#075B49]/40 hover:shadow-[var(--shadow-hover)]">
                  <span className={`inline-flex h-9 w-9 items-center justify-center rounded-xl ${c.tone}`}><c.icon className="h-4.5 w-4.5" /></span>
                  <span className="mt-2.5 block font-display text-2xl font-extrabold text-primary">
                    {c.key === "completionRate" ? (rate === undefined ? "—" : `${Math.round(rate <= 1 ? rate * 100 : rate)}%`) : fmtNum(k[c.key])}
                  </span>
                  <span className="mt-0.5 block text-xs font-semibold text-muted">{c.label}</span>
                </button>
              ))}
              {optional.map((c) => (
                <button key={c.key} type="button" onClick={() => go("history", undefined, `Use the status filter inside history to see “${c.label.toLowerCase()}” records for the selected dates.`)}
                  className="rounded-2xl border border-border bg-card p-4 text-left transition hover:-translate-y-0.5 hover:border-[#075B49]/40">
                  <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#075B49]/10 text-[#075B49]"><c.icon className="h-4.5 w-4.5" /></span>
                  <span className="mt-2.5 block font-display text-2xl font-extrabold text-primary">{fmtNum(k[c.key])}</span>
                  <span className="mt-0.5 block text-xs font-semibold text-muted">{c.label}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
      <HrAttendanceOverview onOpenManual={onOpenManual} />
    </div>
  );
}

/* ----------------------------- Live attendance ---------------------------- */
function LiveSection({ seed }: { seed: LiveSeed }) {
  const toast = useToast();
  const [events, setEvents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [paused, setPaused] = useState(false);
  const [role, setRole] = useState(seed.role);
  const [status, setStatus] = useState(seed.status);
  const [action, setAction] = useState(seed.action);
  const [search, setSearch] = useState(seed.search);
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const seen = useRef<Set<string> | null>(null);
  const load = useCallback(async (announce: boolean) => {
    try {
      const data = await entGet("live");
      const list = rows(data, "events", "items", "rows", "live", "attendance");
      const ids = list.map((r) => idOf(r) || `${pick(r, "userId", "name")}-${pick(r, "at", "time", "createdAt")}`);
      if (announce && seen.current) {
        const newIdx = ids.map((id, i) => (seen.current!.has(id) ? -1 : i)).filter((i) => i >= 0);
        if (newIdx.length) {
          setFresh(new Set(newIdx.map((i) => ids[i])));
          if (newIdx.length === 1) { const r = list[newIdx[0]]; toast.info(`${pick(r, "name", "userName") ?? "Someone"} — ${title(pick(r, "action", "type", "status") ?? "attendance event")}`, "New attendance event"); }
          else toast.info(`${newIdx.length} new attendance events just came in.`, "Live attendance");
        }
      }
      seen.current = new Set(ids);
      setEvents(list); setError("");
    } catch (e: any) { setError(e?.message || "Could not load live attendance."); }
    setLoading(false);
  }, [toast]);
  useEffect(() => {
    load(false);
    const tick = () => {
      const hold = document.hidden || !navigator.onLine;
      setPaused(hold);
      if (!hold) load(true);
    };
    const iv = setInterval(tick, 10000);
    const onVis = () => { setPaused(document.hidden || !navigator.onLine); if (!document.hidden && navigator.onLine) load(true); };
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("online", onVis);
    window.addEventListener("offline", onVis);
    return () => { clearInterval(iv); document.removeEventListener("visibilitychange", onVis); window.removeEventListener("online", onVis); window.removeEventListener("offline", onVis); };
  }, [load]);
  const filtered = useMemo(() => events.filter((r) => {
    const hay = [pick(r, "name", "userName"), r.role, pick(r, "bootcamp", "bootcampName"), pick(r, "batch", "batchName"), pick(r, "campus", "campusName"), pick(r, "reference", "confirmationReference"), r.status].join(" ").toLowerCase();
    if (role && String(r.role ?? "").toLowerCase() !== role) return false;
    if (status && !hay.includes(status.toLowerCase()) && !(status === "missing" && !pick(r, "checkOutAt", "checkedOutAt"))) return false;
    if (action && !String(pick(r, "action", "type") ?? "").toLowerCase().replace(/_/g, "-").includes(action)) return false;
    if (search && !hay.includes(search.toLowerCase())) return false;
    return true;
  }), [events, role, status, action, search]);
  return (
    <div className="card p-5 sm:p-6">
      <SectionHead icon={Activity} title="Live attendance"
        sub="Updates every 10 seconds while this tab is visible and online."
        action={<span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${paused ? "bg-[#F5C45E]/20 text-[#96600F]" : "bg-[#16A36A]/12 text-[#08745B]"}`}>
          {paused ? <><WifiOff className="h-3.5 w-3.5" /> Paused (hidden or offline)</> : <><span className="h-2 w-2 animate-pulse rounded-full bg-[#16A36A]" /> Live</>}</span>} />
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Search"><span className="relative block"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input className="input !pl-9" placeholder="Name, batch, reference…" value={search} onChange={(e) => setSearch(e.target.value)} /></span></Field>
        <Field label="Role"><select className="input" value={role} onChange={(e) => setRole(e.target.value)}>
          <option value="">All roles</option><option value="student">Student</option><option value="mentor">Mentor</option><option value="staff">Staff</option></select></Field>
        <Field label="Status"><select className="input" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All statuses</option><option value="present">Present</option><option value="late">Late</option><option value="on-time">On time</option><option value="missing">Missing check-out</option></select></Field>
        <Field label="Action"><select className="input" value={action} onChange={(e) => setAction(e.target.value)}>
          <option value="">Check-in &amp; check-out</option><option value="check-in">Check-in</option><option value="check-out">Check-out</option></select></Field>
      </div>
      <div className="mt-5">
        {loading ? <Skeleton h="h-64" /> : error ? <ErrorBox message={error} onRetry={() => { setLoading(true); load(false); }} />
          : !filtered.length ? <Empty text={events.length ? "No live events match these filters." : "No attendance events yet. New check-ins and check-outs will appear here automatically."} /> : (
          <div className="overflow-x-auto rounded-2xl border border-border">
            <table className="w-full min-w-[62rem] text-left text-sm">
              <thead className="bg-[#075B49]/6 text-xs uppercase tracking-wide text-muted"><tr>
                {["Person", "Role", "Bootcamp", "Batch", "Campus", "Action", "Time", "Status", "Late", "Duration", "Method", "Reference"].map((h) => <th key={h} className="px-3 py-2.5 font-semibold">{h}</th>)}
              </tr></thead>
              <tbody>
                {filtered.map((r, i) => {
                  const rowId = idOf(r) || `${pick(r, "userId", "name")}-${pick(r, "at", "time", "createdAt")}`;
                  const name = String(pick(r, "name", "userName") ?? "—");
                  const photo = pick(r, "photoUrl", "avatarUrl", "photo", "profilePhoto");
                  const lateMins = num(pick(r, "lateMinutes", "minutesLate"));
                  return (
                    <tr key={`${rowId}-${i}`} className={`border-t border-border/70 ${fresh.has(rowId) ? "bg-[#E5B94F]/15" : ""}`}>
                      <td className="px-3 py-2.5"><span className="flex items-center gap-2.5">
                        {photo ? <img src={String(photo)} alt="" className="h-9 w-9 shrink-0 rounded-full object-cover" /> :
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#075B49]/12 text-xs font-bold text-[#075B49]">{name.split(" ").map((w) => w[0]).slice(0, 2).join("")}</span>}
                        <span className="font-semibold text-primary">{name}</span></span></td>
                      <td className="px-3 py-2.5">{title(r.role)}</td>
                      <td className="px-3 py-2.5">{String(pick(r, "bootcamp", "bootcampName") ?? "—")}</td>
                      <td className="px-3 py-2.5">{String(pick(r, "batch", "batchName") ?? "—")}</td>
                      <td className="px-3 py-2.5">{String(pick(r, "campus", "campusName") ?? "—")}</td>
                      <td className="px-3 py-2.5"><StatusBadge value={pick(r, "action", "type") ?? "—"} /></td>
                      <td className="whitespace-nowrap px-3 py-2.5">{fmtTime(pick(r, "at", "time", "createdAt", "checkInAt"))}</td>
                      <td className="px-3 py-2.5"><StatusBadge value={r.status ?? (r.isLate ? "late" : "present")} /></td>
                      <td className="px-3 py-2.5">{lateMins !== undefined ? (lateMins > 0 ? `${lateMins} min` : "—") : r.isLate ? "Late" : "—"}</td>
                      <td className="px-3 py-2.5">{fmtDuration(r)}</td>
                      <td className="px-3 py-2.5">{title(pick(r, "method", "source") ?? "—")}</td>
                      <td className="px-3 py-2.5 font-mono text-xs">{String(pick(r, "reference", "confirmationReference") ?? "—")}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

/* ----------------------- Corrections & exceptions ------------------------- */
function CorrectionsSection({ refreshKey, onReviewed }: { refreshKey: number; onReviewed: () => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState("");
  const { data, loading, error, reload } = useLoader(() => entGet("exceptions"), [refreshKey]);
  const list = rows(data, "exceptions", "items", "rows");
  const act = async (r: any, status: string) => {
    setBusy(idOf(r) + status);
    try {
      await entPost("updateException", { id: idOf(r), exceptionId: idOf(r), status });
      toast.success(`Exception marked ${status}.`);
      await reload(); onReviewed();
    } catch (e: any) { toast.error(e?.message || "Could not update this exception."); }
    setBusy("");
  };
  return (
    <div className="space-y-5">
      <div className="card p-5 sm:p-6">
        <SectionHead icon={Wrench} title="Correction requests"
          sub="Approve or reject user requests. Original records are preserved in the attendance history." />
        <div className="mt-4"><CorrectionRequests mode="hr" onReviewed={onReviewed} /></div>
      </div>
      <div className="card p-5 sm:p-6">
        <SectionHead icon={AlertTriangle} title="Exceptions"
          sub="Attendance exceptions that need an HR decision, such as missing check-outs or out-of-window scans."
          action={<button type="button" onClick={reload} className="btn btn-secondary btn-sm"><RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh</button>} />
        <div className="mt-4">
          {loading && !data ? <Skeleton /> : error ? <ErrorBox message={error} onRetry={reload} />
            : !list.length ? <Empty text="No exceptions to review right now." /> : (
            <ul className="divide-y divide-border/70">
              {list.map((r, i) => {
                const st = String(r.status ?? "pending").toLowerCase();
                return (
                  <li key={idOf(r) || i} className="flex flex-wrap items-center gap-3 py-3.5">
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-primary">{String(pick(r, "name", "userName") ?? "—")} <span className="text-xs font-medium text-muted">· {title(r.role)}</span></p>
                      <p className="mt-0.5 text-sm text-muted">{title(pick(r, "type", "exceptionType") ?? "Exception")}{r.reason ? ` — ${r.reason}` : ""}</p>
                      <p className="mt-0.5 text-xs text-muted">{fmtDate(pick(r, "date", "createdAt"))}{pick(r, "batch", "batchName") ? ` · ${pick(r, "batch", "batchName")}` : ""}{pick(r, "reference") ? ` · Ref ${r.reference}` : ""}</p>
                    </div>
                    <StatusBadge value={r.status ?? "pending"} />
                    {st === "pending" && (
                      <span className="flex gap-2">
                        <button type="button" disabled={!!busy} onClick={() => act(r, "approved")} className="btn btn-primary btn-sm">
                          {busy === idOf(r) + "approved" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />} Approve</button>
                        <button type="button" disabled={!!busy} onClick={() => act(r, "rejected")} className="btn btn-secondary btn-sm">
                          {busy === idOf(r) + "rejected" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <XCircle className="h-3.5 w-3.5" />} Reject</button>
                        <button type="button" disabled={!!busy} onClick={() => act(r, "resolved")} className="btn btn-ghost btn-sm">Mark resolved</button>
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

/* -------------------------------- Policies -------------------------------- */
const SCOPES = [["organization", "Whole organization"], ["role", "Role"], ["campus", "Campus"], ["batch", "Batch"], ["bootcamp", "Bootcamp"]] as const;
function PoliciesSection({ refreshKey, onSaved }: { refreshKey: number; onSaved: () => void }) {
  const toast = useToast();
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    name: "", scope: "organization", scopeId: "", shiftStart: "17:00", shiftEnd: "23:00",
    graceMinutes: 15, lateThresholdMinutes: 30, minDurationMinutes: 120, earliestCheckout: "",
    allowMultipleSessions: false,
  });
  const { data, loading, error, reload } = useLoader(async () => {
    const [policies, campuses, batches, bootcamps] = await Promise.allSettled([
      entGet("policies"), getJson("/api/campuses"), getJson("/api/batches"), getJson("/api/bootcamps"),
    ]);
    if (policies.status === "rejected") throw policies.reason;
    const opts = (r: PromiseSettledResult<any>) => (r.status === "fulfilled" ? rows(r.value, "items") : []);
    return { policies: policies.value, campuses: opts(campuses), batches: opts(batches), bootcamps: opts(bootcamps) };
  }, [refreshKey]);
  const list = rows(data?.policies, "policies", "items", "rows");
  const targetOptions: any[] = form.scope === "campus" ? (data?.campuses ?? [])
    : form.scope === "batch" ? (data?.batches ?? [])
    : form.scope === "bootcamp" ? (data?.bootcamps ?? [])
    : form.scope === "role" ? [{ _id: "student", name: "Student" }, { _id: "mentor", name: "Mentor" }, { _id: "staff", name: "Staff" }]
    : [];
  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.scope !== "organization" && !form.scopeId) { toast.error("Choose what this policy applies to."); return; }
    if (form.shiftStart === form.shiftEnd) { toast.error("Shift start and end must be different."); return; }
    setSaving(true);
    try {
      await entPost("createPolicy", {
        name: form.name.trim() || undefined, scope: form.scope,
        scopeId: form.scope === "organization" ? undefined : form.scopeId,
        scopeValue: form.scope === "organization" ? undefined : form.scopeId,
        shiftStart: form.shiftStart, shiftEnd: form.shiftEnd,
        graceMinutes: Number(form.graceMinutes), lateThresholdMinutes: Number(form.lateThresholdMinutes),
        minDurationMinutes: Number(form.minDurationMinutes),
        earliestCheckout: form.earliestCheckout || undefined,
        allowMultipleSessions: form.allowMultipleSessions,
      });
      toast.success("Attendance policy created.");
      setForm((f) => ({ ...f, name: "", scopeId: "" }));
      await reload(); onSaved();
    } catch (err: any) { toast.error(err?.message || "Could not create this policy."); }
    setSaving(false);
  };
  return (
    <div className="space-y-5">
      <div className="card p-5 sm:p-6">
        <SectionHead icon={Settings2} title="Scoped attendance policies"
          sub="A policy can apply to the whole organization, one role, campus, batch or bootcamp. More specific scopes should win over wider ones." />
        <div className="mt-4">
          {loading && !data ? <Skeleton /> : error ? <ErrorBox message={error} onRetry={reload} />
            : !list.length ? <Empty text="No scoped policies yet. The organization-wide settings below still apply. Create the first scoped policy with the form." /> : (
            <div className="overflow-x-auto rounded-2xl border border-border">
              <table className="w-full min-w-[48rem] text-left text-sm">
                <thead className="bg-[#075B49]/6 text-xs uppercase tracking-wide text-muted"><tr>
                  {["Policy", "Applies to", "Shift", "Grace", "Late after", "Min duration", "Earliest check-out", "Multiple sessions"].map((h) => <th key={h} className="px-3 py-2.5 font-semibold">{h}</th>)}
                </tr></thead>
                <tbody>{list.map((p, i) => (
                  <tr key={idOf(p) || i} className="border-t border-border/70">
                    <td className="px-3 py-2.5 font-semibold text-primary">{String(p.name ?? "Attendance policy")}</td>
                    <td className="px-3 py-2.5">{title(p.scope)}{pick(p, "scopeName", "scopeLabel") ? ` · ${pick(p, "scopeName", "scopeLabel")}` : p.scopeValue && p.scope === "role" ? ` · ${title(p.scopeValue)}` : ""}</td>
                    <td className="whitespace-nowrap px-3 py-2.5">{p.shiftStart ?? "—"} – {p.shiftEnd ?? "—"}</td>
                    <td className="px-3 py-2.5">{fmtNum(p.graceMinutes)} min</td>
                    <td className="px-3 py-2.5">{fmtNum(pick(p, "lateThresholdMinutes", "lateAfterMinutes"))} min</td>
                    <td className="px-3 py-2.5">{fmtNum(pick(p, "minDurationMinutes", "minWorkedMinutes"))} min</td>
                    <td className="px-3 py-2.5">{p.earliestCheckout ?? "—"}</td>
                    <td className="px-3 py-2.5">{pick(p, "allowMultipleSessions", "multipleSessions") ? "Allowed" : "Single"}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </div>
        <form onSubmit={create} className="mt-6 rounded-2xl border border-border bg-[#075B49]/4 p-4 sm:p-5">
          <h4 className="font-display text-[15px] font-bold text-primary">Create a policy</h4>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Policy name (optional)"><input className="input" placeholder="e.g. Evening batch policy" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
            <Field label="Applies to"><select className="input" value={form.scope} onChange={(e) => setForm({ ...form, scope: e.target.value, scopeId: "" })}>
              {SCOPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
            {form.scope !== "organization" && (
              <Field label={form.scope === "role" ? "Role" : title(form.scope)}>
                <select className="input" value={form.scopeId} onChange={(e) => setForm({ ...form, scopeId: e.target.value })} required>
                  <option value="">Select…</option>
                  {targetOptions.map((o: any) => <option key={idOf(o)} value={idOf(o)}>{o.name}{o.code ? ` (${o.code})` : ""}</option>)}
                </select>
                {!targetOptions.length && <span className="mt-1 block text-xs text-muted">No {form.scope} records were returned by the API.</span>}
              </Field>
            )}
            <Field label="Shift start"><input type="time" required className="input" value={form.shiftStart} onChange={(e) => setForm({ ...form, shiftStart: e.target.value })} /></Field>
            <Field label="Shift end"><input type="time" required className="input" value={form.shiftEnd} onChange={(e) => setForm({ ...form, shiftEnd: e.target.value })} /></Field>
            <Field label="Grace period (minutes)"><input type="number" min={0} max={180} required className="input" value={form.graceMinutes} onChange={(e) => setForm({ ...form, graceMinutes: Number(e.target.value) })} /></Field>
            <Field label="Late after (minutes)"><input type="number" min={0} max={600} required className="input" value={form.lateThresholdMinutes} onChange={(e) => setForm({ ...form, lateThresholdMinutes: Number(e.target.value) })} /></Field>
            <Field label="Minimum duration (minutes)"><input type="number" min={0} max={720} required className="input" value={form.minDurationMinutes} onChange={(e) => setForm({ ...form, minDurationMinutes: Number(e.target.value) })} /></Field>
            <Field label="Earliest check-out (optional)"><input type="time" className="input" value={form.earliestCheckout} onChange={(e) => setForm({ ...form, earliestCheckout: e.target.value })} /></Field>
          </div>
          <label className="mt-4 flex cursor-pointer items-center gap-2.5 text-sm font-medium text-primary">
            <input type="checkbox" className="h-4 w-4 accent-[#075B49]" checked={form.allowMultipleSessions}
              onChange={(e) => setForm({ ...form, allowMultipleSessions: e.target.checked })} />
            Allow multiple check-in / check-out sessions in one day
          </label>
          <button type="submit" disabled={saving} className="btn btn-primary mt-5">
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} {saving ? "Creating…" : "Create policy"}
          </button>
        </form>
      </div>
      <div className="max-w-3xl"><AttendancePolicyPanel key={refreshKey} onSaved={onSaved} /></div>
    </div>
  );
}

/* ------------------------------- Campus & GPS ------------------------------ */
function CampusSection({ goPolicies }: { goPolicies: () => void }) {
  const { data, loading, error, reload } = useLoader(async () => {
    const [campuses, settings] = await Promise.allSettled([getJson("/api/campuses"), getJson("/api/attendance/settings")]);
    if (campuses.status === "rejected") throw campuses.reason;
    return {
      campuses: rows(campuses.value, "items"),
      policy: settings.status === "fulfilled" ? settings.value?.policy : null,
    };
  }, []);
  const policy = data?.policy;
  return (
    <div className="space-y-5">
      <div className="card p-5 sm:p-6">
        <SectionHead icon={MapPin} title="Campus & GPS"
          sub="Campus records and the GPS geofence that attendance check-ins are verified against."
          action={<button type="button" onClick={reload} className="btn btn-secondary btn-sm"><RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh</button>} />
        <div className="mt-4 rounded-2xl border border-[#E5B94F]/40 bg-[#F5C45E]/10 px-4 py-3 text-sm text-primary">
          <p className="flex gap-2"><Info className="mt-0.5 h-4 w-4 shrink-0 text-[#96600F]" />
            <span>When GPS verification is on, a check-in is only accepted inside the active campus radius below.
            {policy ? <> It is currently <strong>{policy.geofenceEnabled ? "on" : "off"}</strong> for <strong>{policy.campus?.name ?? "the active campus"}</strong>
            {policy.timezone ? <> · Timezone <strong>{policy.timezone}</strong></> : null}.</> : " The settings API did not return the current geofence state."}
            {" "}Edit coordinates, radius and the on/off switch in the policy panel.</span></p>
          <button type="button" onClick={goPolicies} className="btn btn-accent btn-sm mt-3"><Settings2 className="h-3.5 w-3.5" /> Open policy &amp; GPS settings</button>
        </div>
        <div className="mt-5">
          {loading && !data ? <Skeleton /> : error ? <ErrorBox message={error} onRetry={reload} />
            : !data?.campuses.length ? <Empty text="No campus records yet. Add the campus point in the policy panel so GPS verification can be enabled." /> : (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {data.campuses.map((c: any, i: number) => {
                const isActive = !!policy?.campus && ((policy.campus._id && String(policy.campus._id) === idOf(c)) || policy.campus.name === c.name);
                const hasCoords = c.latitude != null && c.longitude != null;
                return (
                  <div key={idOf(c) || i} className="rounded-2xl border border-border bg-card p-4">
                    <div className="flex items-start justify-between gap-2">
                      <p className="flex items-center gap-2 font-display font-bold text-primary"><Building2 className="h-4 w-4 text-[#075B49]" /> {c.name}</p>
                      {isActive && <span className="rounded-full bg-[#E5B94F]/25 px-2.5 py-0.5 text-xs font-bold text-[#96600F]">Active geofence</span>}
                    </div>
                    <dl className="mt-3 space-y-1.5 text-sm">
                      <div className="flex justify-between gap-3"><dt className="text-muted">City</dt><dd className="text-right font-medium">{c.city ?? "—"}</dd></div>
                      <div className="flex justify-between gap-3"><dt className="text-muted">Address</dt><dd className="text-right font-medium">{c.address ?? "—"}</dd></div>
                      <div className="flex justify-between gap-3"><dt className="text-muted">Coordinates</dt><dd className="text-right font-medium">{hasCoords ? `${Number(c.latitude).toFixed(5)}, ${Number(c.longitude).toFixed(5)}` : "Not set"}</dd></div>
                      <div className="flex justify-between gap-3"><dt className="text-muted">Geofence radius</dt><dd className="text-right font-medium">{c.geofenceRadiusMeters ?? 150} m</dd></div>
                      <div className="flex justify-between gap-3"><dt className="text-muted">GPS status</dt><dd className="text-right"><StatusBadge value={!hasCoords ? "No coordinates" : isActive ? (policy.geofenceEnabled ? "Enforced" : "Set, not enforced") : "Saved"} /></dd></div>
                    </dl>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ----------------------------- Shift management ---------------------------- */
function ShiftsSection({ refreshKey, onSaved }: { refreshKey: number; onSaved: () => void }) {
  const toast = useToast();
  const [saving, setSaving] = useState(false);
  const [editedForm, setEditedForm] = useState<null | { shiftStart: string; shiftEnd: string; graceMinutes: number; minWorkedMinutes: number }>(null);
  const { data, loading, error, reload } = useLoader(async () => {
    const [settings, policies, batches] = await Promise.allSettled([
      getJson("/api/attendance/settings"), entGet("policies"), getJson("/api/batches"),
    ]);
    if (settings.status === "rejected") throw settings.reason;
    return {
      policy: settings.value?.policy ?? null,
      policies: policies.status === "fulfilled" ? rows(policies.value, "policies", "items") : [],
      batches: batches.status === "fulfilled" ? rows(batches.value, "items") : [],
    };
  }, [refreshKey]);
  const policy = data?.policy;
  const form = editedForm ?? (policy
    ? { shiftStart: policy.shiftStart, shiftEnd: policy.shiftEnd, graceMinutes: policy.graceMinutes, minWorkedMinutes: policy.minWorkedMinutes ?? 120 }
    : { shiftStart: "17:00", shiftEnd: "23:00", graceMinutes: 15, minWorkedMinutes: 120 });
  const setForm = (next: typeof form) => setEditedForm(next);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!policy) { toast.error("Current shift settings were not loaded, so nothing was changed."); return; }
    if (form.shiftStart === form.shiftEnd) { toast.error("Shift start and end must be different."); return; }
    setSaving(true);
    try {
      // The settings API saves shift + campus together; send the loaded campus
      // back unchanged so editing the shift never wipes GPS settings.
      const res = await fetch("/api/attendance/settings", {
        method: "PATCH", headers: { "Content-Type": "application/json" }, credentials: "include",
        body: JSON.stringify({
          shiftStart: form.shiftStart, shiftEnd: form.shiftEnd,
          graceMinutes: Number(form.graceMinutes), minWorkedMinutes: Number(form.minWorkedMinutes),
          geofenceEnabled: !!policy.geofenceEnabled, enforceShiftWindow: !!policy.enforceShiftWindow,
          manualAttendanceEnabled: policy.manualAttendanceEnabled !== false,
          campus: {
            name: policy.campus?.name || "Main Campus", city: policy.campus?.city, address: policy.campus?.address,
            latitude: policy.campus?.latitude ?? null, longitude: policy.campus?.longitude ?? null,
            geofenceRadiusMeters: policy.campus?.geofenceRadiusMeters || 150,
          },
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Could not save shift settings.");
      toast.success("Shift settings saved. New check-ins use these times.");
      await reload(); onSaved();
    } catch (err: any) { toast.error(err?.message || "Could not save shift settings."); }
    setSaving(false);
  };
  return (
    <div className="space-y-5">
      <div className="card p-5 sm:p-6">
        <SectionHead icon={Clock} title="Shift management"
          sub={policy ? `Organization shift ${policy.shiftStart} – ${policy.shiftEnd}${policy.timezone ? ` · ${policy.timezone}` : ""}. Scoped policies can override it per role, campus, batch or bootcamp.` : "Organization shift settings."} />
        <div className="mt-4">
          {loading && !data ? <Skeleton /> : error ? <ErrorBox message={error} onRetry={reload} /> : (
            <>
              <form onSubmit={save} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                <Field label="Shift start"><input type="time" required className="input" value={form.shiftStart} onChange={(e) => setForm({ ...form, shiftStart: e.target.value })} /></Field>
                <Field label="Shift end"><input type="time" required className="input" value={form.shiftEnd} onChange={(e) => setForm({ ...form, shiftEnd: e.target.value })} /></Field>
                <Field label="Grace period (minutes)"><input type="number" min={0} max={180} required className="input" value={form.graceMinutes} onChange={(e) => setForm({ ...form, graceMinutes: Number(e.target.value) })} /></Field>
                <Field label="Minimum duration (minutes)"><input type="number" min={0} max={720} required className="input" value={form.minWorkedMinutes} onChange={(e) => setForm({ ...form, minWorkedMinutes: Number(e.target.value) })} /></Field>
                <div className="flex items-end"><button type="submit" disabled={saving || !policy} className="btn btn-primary w-full">
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} {saving ? "Saving…" : "Save shift"}</button></div>
              </form>
              <h4 className="mt-7 font-display text-[15px] font-bold text-primary">Scoped shift overrides</h4>
              {!data?.policies.length ? <div className="mt-3"><Empty text="No scoped policies yet — everyone follows the organization shift above. Add overrides in Attendance Policies." /></div> : (
                <ul className="mt-3 divide-y divide-border/70">
                  {data.policies.map((p: any, i: number) => (
                    <li key={idOf(p) || i} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                      <span><strong className="text-primary">{p.name ?? "Attendance policy"}</strong> <span className="text-muted">· {title(p.scope)}{pick(p, "scopeName", "scopeLabel") ? ` · ${pick(p, "scopeName", "scopeLabel")}` : ""}</span></span>
                      <span className="font-medium">{p.shiftStart ?? "—"} – {p.shiftEnd ?? "—"} <span className="text-muted">· grace {fmtNum(p.graceMinutes)} min · min {fmtNum(pick(p, "minDurationMinutes", "minWorkedMinutes"))} min</span></span>
                    </li>
                  ))}
                </ul>
              )}
              <h4 className="mt-7 font-display text-[15px] font-bold text-primary">Batch schedules</h4>
              {!data?.batches.length ? <div className="mt-3"><Empty text="No batches were returned by the API." /></div> : (
                <ul className="mt-3 divide-y divide-border/70">
                  {data.batches.map((b: any, i: number) => (
                    <li key={idOf(b) || i} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                      <span className="flex items-center gap-2"><Layers className="h-4 w-4 text-[#075B49]" /><strong className="text-primary">{b.name}</strong>{b.code && <span className="text-muted">({b.code})</span>}</span>
                      <span className="text-muted">{b.shift || b.schedule || "No shift text set on this batch"}</span>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/* --------------------------- Holidays & calendar --------------------------- */
function HolidaysSection() {
  const toast = useToast();
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState("");
  const [form, setForm] = useState({ name: "", date: isoDay(new Date()), endDate: "", type: "holiday", description: "" });
  const { data, loading, error, reload } = useLoader(async () => {
    const [hol, leave] = await Promise.allSettled([entGet("holidays"), entGet("leave")]);
    if (hol.status === "rejected" && leave.status === "rejected") throw hol.reason;
    const holData = hol.status === "fulfilled" ? hol.value : null;
    const leaveData = leave.status === "fulfilled" ? leave.value : null;
    return {
      holidays: rows(holData, "holidays", "items", "calendar"),
      leave: [...rows(holData, "leave", "leaveRequests"), ...rows(leaveData, "leave", "leaveRequests", "items")]
        .filter((r, i, arr) => !idOf(r) || arr.findIndex((x) => idOf(x) === idOf(r)) === i),
    };
  }, []);
  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.endDate && form.endDate < form.date) { toast.error("End date cannot be before the start date."); return; }
    setBusy("create");
    try {
      await entPost("createHoliday", { name: form.name.trim(), date: form.date, endDate: form.endDate || undefined, type: form.type, description: form.description.trim() || undefined });
      toast.success("Holiday added to the calendar.");
      setForm({ name: "", date: isoDay(new Date()), endDate: "", type: "holiday", description: "" });
      await reload();
    } catch (err: any) { toast.error(err?.message || "Could not add this holiday."); }
    setBusy("");
  };
  const remove = async (h: any) => {
    setBusy("del" + idOf(h));
    try { await entPost("deleteHoliday", { id: idOf(h), holidayId: idOf(h) }); toast.success("Holiday removed."); await reload(); }
    catch (err: any) { toast.error(err?.message || "Could not remove this holiday."); }
    setBusy("");
  };
  const review = async (r: any, status: string) => {
    setBusy(idOf(r) + status);
    try {
      await entPost("reviewLeave", { id: idOf(r), leaveId: idOf(r), status, note: note.trim() || undefined });
      toast.success(`Leave request ${status}.`); setNote(""); await reload();
    } catch (err: any) { toast.error(err?.message || "Could not review this leave request."); }
    setBusy("");
  };
  return (
    <div className="space-y-5">
      <div className="card p-5 sm:p-6">
        <SectionHead icon={CalendarDays} title="Holidays & calendar"
          sub="Holidays are excluded from absence counting. Add campus closures and public holidays here."
          action={<button type="button" onClick={reload} className="btn btn-secondary btn-sm"><RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh</button>} />
        <div className="mt-4">
          {loading && !data ? <Skeleton /> : error ? <ErrorBox message={error} onRetry={reload} />
            : !data?.holidays.length ? <Empty text="No holidays on the calendar yet." /> : (
            <ul className="divide-y divide-border/70">
              {data.holidays.map((h: any, i: number) => (
                <li key={idOf(h) || i} className="flex flex-wrap items-center gap-3 py-3.5">
                  <span className="icon-tile h-10 w-10 shrink-0 rounded-xl"><Palmtree className="h-5 w-5" /></span>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-primary">{h.name ?? h.title ?? "Holiday"}</p>
                    <p className="text-xs text-muted">{fmtDate(pick(h, "date", "startDate"))}{h.endDate && h.endDate !== h.date ? ` – ${fmtDate(h.endDate)}` : ""}{h.description ? ` · ${h.description}` : ""}</p>
                  </div>
                  <StatusBadge value={h.type ?? "holiday"} />
                  <button type="button" disabled={!!busy} onClick={() => remove(h)} className="btn btn-ghost btn-sm !text-[#B42323]" aria-label={`Delete ${h.name ?? "holiday"}`}>
                    {busy === "del" + idOf(h) ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />} Delete</button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <form onSubmit={create} className="mt-6 rounded-2xl border border-border bg-[#075B49]/4 p-4 sm:p-5">
          <h4 className="font-display text-[15px] font-bold text-primary">Add a holiday</h4>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Name"><input required className="input" placeholder="e.g. Eid holiday" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
            <Field label="Date"><input type="date" required className="input" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></Field>
            <Field label="End date (optional)"><input type="date" className="input" value={form.endDate} min={form.date} onChange={(e) => setForm({ ...form, endDate: e.target.value })} /></Field>
            <Field label="Type"><select className="input" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
              <option value="holiday">Holiday</option><option value="campus-closure">Campus closure</option><option value="event">Event</option><option value="exam">Exam</option></select></Field>
            <div className="sm:col-span-2 lg:col-span-3"><Field label="Note (optional)"><input className="input" placeholder="Shown with the calendar entry" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field></div>
            <div className="flex items-end"><button type="submit" disabled={busy === "create"} className="btn btn-primary w-full">
              {busy === "create" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} Add holiday</button></div>
          </div>
        </form>
      </div>
      <div className="card p-5 sm:p-6">
        <SectionHead icon={CalendarCheck} title="Leave requests" sub="Review leave so approved days are not counted as absent." />
        <div className="mt-4">
          {loading && !data ? <Skeleton /> : error ? <ErrorBox message={error} onRetry={reload} />
            : !data?.leave.length ? <Empty text="No leave requests to review." /> : (
            <>
              <Field label="Review note (optional, sent with your next decision)">
                <input className="input" placeholder="e.g. Approved — rest well" value={note} onChange={(e) => setNote(e.target.value)} /></Field>
              <ul className="mt-2 divide-y divide-border/70">
                {data.leave.map((r: any, i: number) => {
                  const st = String(r.status ?? "pending").toLowerCase();
                  return (
                    <li key={idOf(r) || i} className="flex flex-wrap items-center gap-3 py-3.5">
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-primary">{String(pick(r, "name", "userName") ?? "—")} <span className="text-xs font-medium text-muted">· {title(r.role)}</span></p>
                        <p className="mt-0.5 text-sm text-muted">{fmtDate(pick(r, "from", "startDate", "date"))}{pick(r, "to", "endDate") ? ` – ${fmtDate(pick(r, "to", "endDate"))}` : ""}{r.reason ? ` · ${r.reason}` : ""}</p>
                      </div>
                      <StatusBadge value={r.status ?? "pending"} />
                      {st === "pending" && (
                        <span className="flex gap-2">
                          <button type="button" disabled={!!busy} onClick={() => review(r, "approved")} className="btn btn-primary btn-sm">
                            {busy === idOf(r) + "approved" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />} Approve</button>
                          <button type="button" disabled={!!busy} onClick={() => review(r, "rejected")} className="btn btn-secondary btn-sm">
                            {busy === idOf(r) + "rejected" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <XCircle className="h-3.5 w-3.5" />} Reject</button>
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/* ------------------------------ Notifications ------------------------------ */
function NotificationsSection({ onUnread }: { onUnread: (n: number) => void }) {
  const toast = useToast();
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [busy, setBusy] = useState("");
  const { data, loading, error, reload, setData } = useLoader(() => getJson("/api/notifications"), []);
  const items: any[] = rows(data, "items");
  const unread = num(data?.unread) ?? items.filter((n) => !n.read).length;
  useEffect(() => { onUnread(unread); }, [unread, onUnread]);
  const mark = async (body: Record<string, any>, apply: (list: any[]) => any[], msg: string) => {
    setBusy(JSON.stringify(body));
    try {
      const res = await fetch("/api/notifications", {
        method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify(body),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Could not update notifications.");
      const next = apply(items);
      setData({ items: next, unread: next.filter((n) => !n.read).length });
      toast.success(msg);
    } catch (e: any) { toast.error(e?.message || "Could not update notifications."); }
    setBusy("");
  };
  const shown = filter === "unread" ? items.filter((n) => !n.read) : items;
  return (
    <div className="card p-5 sm:p-6">
      <SectionHead icon={Bell} title="Notification center"
        sub={unread ? `${unread} unread notification${unread === 1 ? "" : "s"}.` : "You are all caught up."}
        action={<span className="flex flex-wrap gap-2">
          <button type="button" onClick={reload} className="btn btn-secondary btn-sm"><RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh</button>
          <button type="button" disabled={!unread || !!busy} onClick={() => mark({ markAllRead: true }, (l) => l.map((n) => ({ ...n, read: true })), "All notifications marked as read.")} className="btn btn-primary btn-sm">Mark all read</button>
        </span>} />
      <div className="mt-4 flex gap-2" role="group" aria-label="Notification filter">
        {(["all", "unread"] as const).map((f) => (
          <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)}
            className={`rounded-full px-3.5 py-1.5 text-sm font-semibold transition ${filter === f ? "bg-[#075B49] text-white shadow" : "bg-[#075B49]/8 text-[#075B49] hover:bg-[#075B49]/15"}`}>
            {f === "all" ? `All (${items.length})` : `Unread (${unread})`}</button>
        ))}
      </div>
      <div className="mt-4">
        {loading && !data ? <Skeleton /> : error ? <ErrorBox message={error} onRetry={reload} />
          : !shown.length ? <Empty text={filter === "unread" ? "No unread notifications." : "No notifications yet. Attendance alerts will appear here."} /> : (
          <ul className="divide-y divide-border/70">
            {shown.map((n, i) => (
              <li key={idOf(n) || i} className={`flex flex-wrap items-start gap-3 py-3.5 ${n.read ? "opacity-75" : ""}`}>
                <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${n.read ? "bg-border" : "bg-[#E5B94F]"}`} aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-primary">{n.title ?? "Notification"}</p>
                  {n.body && <p className="mt-0.5 text-sm text-muted">{n.body}</p>}
                  <p className="mt-1 text-xs text-muted">{fmtTime(n.createdAt)}{n.type ? ` · ${title(n.type)}` : ""}</p>
                </div>
                {n.link && <a href={n.link} className="btn btn-ghost btn-sm">Open</a>}
                {!n.read && (
                  <button type="button" disabled={!!busy}
                    onClick={() => mark({ id: idOf(n) }, (l) => l.map((x) => (idOf(x) === idOf(n) ? { ...x, read: true } : x)), "Notification marked as read.")}
                    className="btn btn-secondary btn-sm">Mark read</button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

/* --------------------------- Analytics & reports --------------------------- */
const groupItems = (list: any[]) => list.map((r) => ({
  label: String(pick(r, "label", "name", "role", "bootcamp", "batch", "campus", "date") ?? "—"),
  value: num(pick(r, "present", "count", "value", "total", "checkIns")) ?? 0,
  hint: num(r.absent) !== undefined ? `${r.absent} absent` : num(r.rate) !== undefined ? `${Math.round(num(r.rate)! <= 1 ? num(r.rate)! * 100 : num(r.rate)!)}%` : undefined,
}));
function AnalyticsSection({ refreshKey }: { refreshKey: number }) {
  const today = isoDay(new Date());
  const [range, setRange] = useState(() => { const d = new Date(); d.setDate(d.getDate() - 29); return { from: isoDay(d), to: today }; });
  const { data, loading, error, reload } = useLoader(
    () => entGet("analytics", { from: range.from, to: range.to }), [range.from, range.to, refreshKey]);
  const a: any = data?.analytics ?? data ?? {};
  const summary: any = a.summary ?? a.totals ?? a;
  const trend = rows(a, "trend", "daily", "byDay");
  const groups: { title: string; items: { label: string; value: number; hint?: string }[] }[] = [
    { title: "By role", items: groupItems(rows(a, "byRole", "roles")) },
    { title: "By bootcamp", items: groupItems(rows(a, "byBootcamp", "bootcamps")) },
    { title: "By batch", items: groupItems(rows(a, "byBatch", "batches")) },
    { title: "By campus", items: groupItems(rows(a, "byCampus", "campuses")) },
  ];
  const flags = [
    { label: "Late arrivals", value: num(pick(summary, "late", "lateCount", "lateStudents")) },
    { label: "Early check-outs", value: num(pick(summary, "earlyCheckout", "earlyCheckouts", "early")) },
    { label: "Missing check-outs", value: num(pick(summary, "missingCheckout", "missingCheckouts")) },
    { label: "Rejected scans", value: num(pick(summary, "rejectedScans", "rejected")) },
  ];
  const exportCsv = () => {
    const esc = (v: any) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const lines = [["Section", "Label", "Present / count", "Absent", "Late"].join(",")];
    trend.forEach((r) => lines.push(["Trend", pick(r, "date", "label"), pick(r, "present", "count"), r.absent, r.late].map(esc).join(",")));
    groups.forEach((g) => g.items.forEach((i) => lines.push([g.title, i.label, i.value, "", ""].map(esc).join(","))));
    flags.forEach((f) => lines.push(["Flags", f.label, f.value ?? "", "", ""].map(esc).join(",")));
    const url = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/csv" }));
    const link = document.createElement("a");
    link.href = url; link.download = `attendance-analytics-${range.from}-to-${range.to}.csv`; link.click();
    URL.revokeObjectURL(url);
  };
  return (
    <div className="space-y-5">
      <div className="card p-5 sm:p-6">
        <SectionHead icon={BarChart3} title="Analytics"
          sub="Attendance patterns from real records. Export or print this view for sharing."
          action={<span className="flex flex-wrap gap-2">
            <button type="button" onClick={exportCsv} disabled={!data} className="btn btn-secondary btn-sm"><Download className="h-3.5 w-3.5" /> Export CSV</button>
            <button type="button" onClick={() => window.print()} className="btn btn-secondary btn-sm"><Printer className="h-3.5 w-3.5" /> Print</button>
          </span>} />
        <div className="mt-4 flex flex-wrap items-end gap-3">
          <Field label="From"><input type="date" className="input" value={range.from} max={range.to} onChange={(e) => setRange((r) => ({ ...r, from: e.target.value }))} /></Field>
          <Field label="To"><input type="date" className="input" value={range.to} min={range.from} onChange={(e) => setRange((r) => ({ ...r, to: e.target.value }))} /></Field>
          <button type="button" onClick={reload} className="btn btn-secondary btn-sm"><RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh</button>
        </div>
        <div className="mt-5">
          {loading && !data ? <Skeleton h="h-72" /> : error ? <ErrorBox message={error} onRetry={reload} /> : (
            <div className="space-y-6">
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                {flags.map((f) => (
                  <div key={f.label} className="rounded-2xl border border-border bg-card p-4">
                    <p className="font-display text-2xl font-extrabold text-primary">{fmtNum(f.value)}</p>
                    <p className="mt-0.5 text-xs font-semibold text-muted">{f.label}</p>
                  </div>
                ))}
              </div>
              <div>
                <h4 className="mb-3 font-display text-[15px] font-bold text-primary">Daily trend (present per day)</h4>
                <Bars items={trend.map((r) => ({ label: fmtDate(pick(r, "date", "label")), value: num(pick(r, "present", "count", "value")) ?? 0, hint: num(r.late) ? `${r.late} late` : undefined }))} />
              </div>
              <div className="grid gap-6 lg:grid-cols-2">
                {groups.map((g) => (
                  <div key={g.title}><h4 className="mb-3 font-display text-[15px] font-bold text-primary">{g.title}</h4><Bars items={g.items} /></div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
      <HrAttendanceReports refreshKey={refreshKey} />
    </div>
  );
}

/* ------------------------- Security & scan logs ---------------------------- */
function SecuritySection() {
  const { data, loading, error, reload } = useLoader(() => entGet("security"), []);
  const logs = rows(data, "scanLogs", "logs", "recentScans", "items");
  const rejected = logs.filter((r) => /reject|denied|failed|invalid|expired/i.test(String(pick(r, "result", "status", "outcome") ?? "")));
  const groupedRaw = rows(data, "rejectedByReason", "byReason", "reasons");
  const grouped = groupedRaw.length
    ? groupedRaw.map((r) => ({ label: title(pick(r, "reason", "label", "result") ?? "Unknown"), value: num(pick(r, "count", "value", "total")) ?? 0 }))
    : Object.entries(rejected.reduce<Record<string, number>>((acc, r) => {
        const k = title(pick(r, "reason", "result", "status") ?? "Rejected"); acc[k] = (acc[k] ?? 0) + 1; return acc;
      }, {})).map(([label, value]) => ({ label, value })).sort((x, y) => y.value - x.value);
  const flagsRaw = rows(data, "riskFlags", "flags", "risks");
  const derivedFlags = Object.entries(rejected.reduce<Record<string, number>>((acc, r) => {
    const k = String(pick(r, "name", "userName") ?? "Unknown user"); acc[k] = (acc[k] ?? 0) + 1; return acc;
  }, {})).filter(([, n]) => n >= 3).map(([name, n]) => ({ name, detail: `${n} rejected scans in the recent log` }));
  return (
    <div className="card p-5 sm:p-6">
      <SectionHead icon={Shield} title="Security & scan logs"
        sub="Rejected QR scans and the recent scan trail. Use this to spot shared codes, expired sessions or GPS problems."
        action={<button type="button" onClick={reload} className="btn btn-secondary btn-sm"><RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh</button>} />
      <div className="mt-5">
        {loading && !data ? <Skeleton h="h-72" /> : error ? <ErrorBox message={error} onRetry={reload} /> : (
          <div className="space-y-6">
            <div className="grid gap-6 lg:grid-cols-2">
              <div>
                <h4 className="mb-3 font-display text-[15px] font-bold text-primary">Rejected scans by reason</h4>
                {grouped.length ? <Bars items={grouped} valueLabel="scans" /> : <Empty text="No rejected scans in the returned log. Good sign." />}
              </div>
              <div>
                <h4 className="mb-3 font-display text-[15px] font-bold text-primary">Risk flags</h4>
                {flagsRaw.length ? (
                  <ul className="space-y-2">{flagsRaw.map((f, i) => (
                    <li key={idOf(f) || i} className="flex gap-2.5 rounded-2xl border border-[#F5C45E]/50 bg-[#F5C45E]/10 px-4 py-3 text-sm">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#96600F]" />
                      <span><strong className="text-primary">{String(pick(f, "name", "userName", "title") ?? "Flag")}</strong>
                      <span className="text-muted"> — {String(pick(f, "detail", "description", "reason") ?? title(f.type))}</span></span>
                    </li>))}</ul>
                ) : derivedFlags.length ? (
                  <>
                    <ul className="space-y-2">{derivedFlags.map((f) => (
                      <li key={f.name} className="flex gap-2.5 rounded-2xl border border-[#F5C45E]/50 bg-[#F5C45E]/10 px-4 py-3 text-sm">
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#96600F]" />
                        <span><strong className="text-primary">{f.name}</strong><span className="text-muted"> — {f.detail}</span></span>
                      </li>))}</ul>
                    <p className="mt-2 text-xs text-muted">Derived from the recent scan log (3+ rejected scans). The API returned no separate risk flags.</p>
                  </>
                ) : <Empty text="No risk flags right now." />}
              </div>
            </div>
            <div>
              <h4 className="mb-3 font-display text-[15px] font-bold text-primary">Recent scan log</h4>
              {!logs.length ? <Empty text="No scan log entries were returned yet." /> : (
                <div className="overflow-x-auto rounded-2xl border border-border">
                  <table className="w-full min-w-[52rem] text-left text-sm">
                    <thead className="bg-[#075B49]/6 text-xs uppercase tracking-wide text-muted"><tr>
                      {["Person", "Role", "Action", "Result", "Reason", "Station / campus", "Time", "Reference"].map((h) => <th key={h} className="px-3 py-2.5 font-semibold">{h}</th>)}
                    </tr></thead>
                    <tbody>{logs.map((r, i) => (
                      <tr key={idOf(r) || i} className="border-t border-border/70">
                        <td className="px-3 py-2.5 font-semibold text-primary">{String(pick(r, "name", "userName") ?? "—")}</td>
                        <td className="px-3 py-2.5">{title(r.role)}</td>
                        <td className="px-3 py-2.5">{title(pick(r, "action", "type") ?? "—")}</td>
                        <td className="px-3 py-2.5"><StatusBadge value={pick(r, "result", "status", "outcome") ?? "—"} /></td>
                        <td className="px-3 py-2.5">{r.reason ? title(r.reason) : "—"}</td>
                        <td className="px-3 py-2.5">{String(pick(r, "station", "device", "campus", "campusName") ?? "—")}</td>
                        <td className="whitespace-nowrap px-3 py-2.5">{fmtTime(pick(r, "at", "time", "createdAt"))}</td>
                        <td className="px-3 py-2.5 font-mono text-xs">{String(pick(r, "reference", "confirmationReference") ?? "—")}</td>
                      </tr>
                    ))}</tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/* ----------------------- Device & session management ----------------------- */
function DevicesSection() {
  const toast = useToast();
  const [busy, setBusy] = useState("");
  const [created, setCreated] = useState<any>(null);
  const [form, setForm] = useState({ name: "", type: "qr-display", location: "" });
  const { data, loading, error, reload } = useLoader(() => entGet("devices"), []);
  const devices = rows(data, "devices", "items");
  const sessions = rows(data, "sessions", "activeQrSessions", "qrSessions");
  const create = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy("create"); setCreated(null);
    try {
      const res = await entPost("createDevice", { name: form.name.trim(), type: form.type, location: form.location.trim() || undefined, campus: form.location.trim() || undefined });
      setCreated(res?.device ?? res);
      toast.success("Device registered.");
      setForm({ name: "", type: "qr-display", location: "" });
      await reload();
    } catch (err: any) { toast.error(err?.message || "Could not register this device."); }
    setBusy("");
  };
  const revoke = async (d: any) => {
    setBusy("rev" + idOf(d));
    try { await entPost("revokeDevice", { id: idOf(d), deviceId: idOf(d) }); toast.success("Device revoked. It can no longer be used for attendance."); await reload(); }
    catch (err: any) { toast.error(err?.message || "Could not revoke this device."); }
    setBusy("");
  };
  const createdCode = created ? pick(created, "deviceCode", "code", "pairingCode", "secret") : undefined;
  return (
    <div className="space-y-5">
      <div className="card p-5 sm:p-6">
        <SectionHead icon={Smartphone} title="Devices"
          sub="Registered QR display and scanner devices. Revoke a device immediately if it is lost or moved."
          action={<button type="button" onClick={reload} className="btn btn-secondary btn-sm"><RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh</button>} />
        <div className="mt-4">
          {loading && !data ? <Skeleton /> : error ? <ErrorBox message={error} onRetry={reload} />
            : !devices.length ? <Empty text="No registered devices yet. Register the HR QR display or a scanner below." /> : (
            <div className="overflow-x-auto rounded-2xl border border-border">
              <table className="w-full min-w-[44rem] text-left text-sm">
                <thead className="bg-[#075B49]/6 text-xs uppercase tracking-wide text-muted"><tr>
                  {["Device", "Type", "Location / campus", "Status", "Last seen", ""].map((h, i) => <th key={i} className="px-3 py-2.5 font-semibold">{h}</th>)}
                </tr></thead>
                <tbody>{devices.map((d, i) => {
                  const st = String(d.status ?? (d.revokedAt ? "revoked" : "active")).toLowerCase();
                  return (
                    <tr key={idOf(d) || i} className="border-t border-border/70">
                      <td className="px-3 py-2.5 font-semibold text-primary">{String(d.name ?? "Device")}</td>
                      <td className="px-3 py-2.5">{title(d.type ?? "—")}</td>
                      <td className="px-3 py-2.5">{String(pick(d, "location", "campus", "campusName") ?? "—")}</td>
                      <td className="px-3 py-2.5"><StatusBadge value={st} /></td>
                      <td className="whitespace-nowrap px-3 py-2.5">{fmtTime(pick(d, "lastSeenAt", "lastUsedAt", "updatedAt"))}</td>
                      <td className="px-3 py-2.5 text-right">
                        {st !== "revoked" && (
                          <button type="button" disabled={!!busy} onClick={() => revoke(d)} className="btn btn-ghost btn-sm !text-[#B42323]">
                            {busy === "rev" + idOf(d) ? <Loader2 className="h-4 w-4 animate-spin" /> : <Ban className="h-4 w-4" />} Revoke</button>
                        )}
                      </td>
                    </tr>
                  );
                })}</tbody>
              </table>
            </div>
          )}
        </div>
        {createdCode && (
          <div className="mt-4 rounded-2xl border border-[#E5B94F]/50 bg-[#F5C45E]/10 px-4 py-3 text-sm" role="status">
            <p className="flex items-center gap-2 font-semibold text-primary"><Fingerprint className="h-4 w-4 text-[#96600F]" /> Device code — shown once, enter it on the device:</p>
            <p className="mt-1 break-all font-mono text-base font-bold text-[#075B49]">{String(createdCode)}</p>
          </div>
        )}
        <form onSubmit={create} className="mt-6 rounded-2xl border border-border bg-[#075B49]/4 p-4 sm:p-5">
          <h4 className="font-display text-[15px] font-bold text-primary">Register a device</h4>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Device name"><input required className="input" placeholder="e.g. Main gate display" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
            <Field label="Type"><select className="input" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
              <option value="qr-display">QR display</option><option value="scanner">Scanner</option><option value="kiosk">Kiosk</option><option value="mobile">Mobile</option></select></Field>
            <Field label="Location / campus (optional)"><input className="input" placeholder="e.g. Main Campus lobby" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} /></Field>
            <div className="flex items-end"><button type="submit" disabled={busy === "create"} className="btn btn-primary w-full">
              {busy === "create" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} Register device</button></div>
          </div>
        </form>
      </div>
      <div className="card p-5 sm:p-6">
        <SectionHead icon={QrCode} title="Active QR sessions" sub="Live QR display sessions that students, mentors and staff can scan right now." />
        <div className="mt-4">
          {loading && !data ? <Skeleton h="h-32" /> : error ? <ErrorBox message={error} onRetry={reload} />
            : !sessions.length ? <Empty text="No active QR sessions. Start one from the QR Command Center." /> : (
            <div className="overflow-x-auto rounded-2xl border border-border">
              <table className="w-full min-w-[40rem] text-left text-sm">
                <thead className="bg-[#075B49]/6 text-xs uppercase tracking-wide text-muted"><tr>
                  {["Station", "Campus", "Started", "Expires", "Status", "Reference"].map((h) => <th key={h} className="px-3 py-2.5 font-semibold">{h}</th>)}
                </tr></thead>
                <tbody>{sessions.map((s, i) => (
                  <tr key={idOf(s) || i} className="border-t border-border/70">
                    <td className="px-3 py-2.5 font-semibold text-primary">{String(pick(s, "station", "stationName", "deviceName", "name") ?? "QR display")}</td>
                    <td className="px-3 py-2.5">{String(pick(s, "campus", "campusName") ?? "—")}</td>
                    <td className="whitespace-nowrap px-3 py-2.5">{fmtTime(pick(s, "startedAt", "createdAt"))}</td>
                    <td className="whitespace-nowrap px-3 py-2.5">{fmtTime(pick(s, "expiresAt", "expiry"))}</td>
                    <td className="px-3 py-2.5"><StatusBadge value={s.status ?? "active"} /></td>
                    <td className="px-3 py-2.5 font-mono text-xs">{String(pick(s, "reference", "sessionReference") ?? "—")}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ---------------------------------- Shell ---------------------------------- */
export function EnterpriseAttendance({ initialSection = "overview" }: { initialSection?: EnterpriseSection }) {
  const [section, setSection] = useState<EnterpriseSection>(initialSection);
  const [refreshKey, setRefreshKey] = useState(0);
  const [liveSeed, setLiveSeed] = useState<LiveSeed>(EMPTY_SEED);
  const [historyHint, setHistoryHint] = useState("");
  const [unread, setUnread] = useState(0);
  const reload = useCallback(() => setRefreshKey((k) => k + 1), []);
  const onUnread = useCallback((n: number) => setUnread(n), []);
  // Unread badge on the nav before the section is opened.
  useEffect(() => {
    getJson("/api/notifications")
      .then((d) => setUnread(num(d?.unread) ?? rows(d, "items").filter((n: any) => !n.read).length))
      .catch(() => { /* badge simply stays hidden */ });
  }, []);
  const go = useCallback((s: EnterpriseSection, seed?: Partial<LiveSeed>, hint?: string) => {
    if (s === "live") setLiveSeed({ ...EMPTY_SEED, ...seed });
    if (s === "history") setHistoryHint(hint ?? "");
    setSection(s);
  }, []);
  return (
    <div className="min-w-0 space-y-5">
      <nav aria-label="Attendance sections"
        className="flex gap-1.5 overflow-x-auto rounded-2xl border border-border bg-card p-1.5 shadow-sm [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:flex-wrap lg:overflow-visible">
        {SECTIONS.map((s) => {
          const active = section === s.key;
          return (
            <button key={s.key} type="button" aria-current={active ? "page" : undefined} onClick={() => go(s.key)}
              className={`inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${active ? "bg-[#075B49] text-white shadow" : "text-muted hover:bg-[#075B49]/8 hover:text-[#075B49]"}`}>
              <s.icon className="h-4 w-4 shrink-0" /> {s.label}
              {s.key === "notifications" && unread > 0 && (
                <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${active ? "bg-[#E5B94F] text-[#075B49]" : "bg-[#DC4545] text-white"}`}>{unread > 99 ? "99+" : unread}</span>
              )}
            </button>
          );
        })}
      </nav>
      {section === "overview" && <OverviewSection go={go} onOpenManual={() => go("manual")} />}
      {section === "qr" && <HrQrCommandCenter onChanged={reload} />}
      {section === "live" && <LiveSection key={JSON.stringify(liveSeed)} seed={liveSeed} />}
      {section === "manual" && <ManualAttendance />}
      {section === "history" && (
        <div className="space-y-4">
          {historyHint && (
            <p className="flex gap-2 rounded-2xl border border-[#E5B94F]/40 bg-[#F5C45E]/10 px-4 py-3 text-sm text-primary" role="status">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#96600F]" /> {historyHint}
              <span className="text-muted">History filters (date, role, status, search) are inside the panel below.</span>
            </p>
          )}
          <HrAttendanceHistory refreshKey={refreshKey} />
        </div>
      )}
      {section === "corrections" && <CorrectionsSection refreshKey={refreshKey} onReviewed={reload} />}
      {section === "policies" && <PoliciesSection refreshKey={refreshKey} onSaved={reload} />}
      {section === "campus" && <CampusSection goPolicies={() => go("policies")} />}
      {section === "shifts" && <ShiftsSection refreshKey={refreshKey} onSaved={reload} />}
      {section === "holidays" && <HolidaysSection />}
      {section === "notifications" && <NotificationsSection onUnread={onUnread} />}
      {section === "analytics" && <AnalyticsSection refreshKey={refreshKey} />}
      {section === "security" && <SecuritySection />}
      {section === "devices" && <DevicesSection />}
    </div>
  );
}