"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import {
  CalendarCheck, ClipboardList, Award, Bell, ArrowRight, BookOpen, Users, Clock, MapPin,
  FolderKanban, TrendingUp, GraduationCap, Sparkles, AlertCircle, QrCode, ShieldCheck,
} from "@/components/icons";
import { CheckInCard } from "@/components/CheckInCard";
import { AttendanceCalendar } from "@/components/AttendanceCalendar";
import { CountUp } from "@/components/motion/CountUp";
import { StaggerGroup, StaggerItem, Reveal } from "@/components/motion/Reveal";
import { useAuth } from "@/components/AuthContext";
import { isOfflineError, nextRetryDelayMs, shouldRetryLoad } from "@/lib/offline-retry";

const EASE = [0.22, 1, 0.36, 1] as const;
const STATUS_LABEL: Record<string, string> = { proposed: "Proposed", in_progress: "In progress", review: "In review", completed: "Completed" };
const STATUS_CHIP: Record<string, string> = {
  proposed: "bg-light-blue text-royal-dark dark:text-royal",
  in_progress: "bg-[#F5C45E]/20 text-[#96600F] dark:text-[#F8D488]",
  review: "bg-[#0879D5]/15 text-[#065E9E] dark:text-[#BFE0F5]",
  completed: "bg-[#16A36A]/12 text-[#08745B] dark:text-[#B9E5D5]",
};
const PROGRESS_ORDER = ["proposed", "in_progress", "review", "completed"];

function greetingFor(hour: number) {
  if (hour < 5) return "Good night";
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function dueMeta(due?: string | null) {
  if (!due) return { label: "No deadline", urgent: false, overdue: false };
  const d = new Date(due);
  const days = Math.ceil((d.getTime() - Date.now()) / 86400000);
  if (days < 0) return { label: `Overdue by ${Math.abs(days)} day${Math.abs(days) === 1 ? "" : "s"}`, urgent: true, overdue: true };
  if (days === 0) return { label: "Due today", urgent: true, overdue: false };
  if (days === 1) return { label: "Due tomorrow", urgent: true, overdue: false };
  return { label: `Due in ${days} days`, urgent: false, overdue: false };
}

export default function StudentOverview() {
  const { user } = useAuth();
  const reduce = useReducedMotion();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [greeting, setGreeting] = useState("Welcome");
  const [todayLabel, setTodayLabel] = useState("");

  const load = useCallback(async (): Promise<void> => {
    const run = async (attempt: number): Promise<void> => {
    // While offline, do not fire requests that only spam the console with
    // ERR_INTERNET_DISCONNECTED. The "online" listener below reloads us.
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setError("You are offline. Check your internet connection. This page will load again when you are back online.");
      setLoading(false);
      return;
    }
    try {
      const res = await fetch("/api/student/home", { credentials: "include" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not load your dashboard");
      setData(json.data);
      setError("");
      setLoading(false);
    } catch (e: any) {
      const online = typeof navigator === "undefined" || navigator.onLine;
      const visible = typeof document === "undefined" || document.visibilityState === "visible";
      if (isOfflineError(e, online)) {
        setError("You are offline. Check your internet connection. This page will load again when you are back online.");
        setLoading(false);
        return;
      }
      if (shouldRetryLoad(attempt, online, visible)) {
        await new Promise((r) => setTimeout(r, nextRetryDelayMs(attempt + 1)));
        return run(attempt + 1);
      }
      setError(e.message || "Could not load your dashboard");
      setLoading(false);
    }
    };
    return run(0);
  }, []);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const onOnline = () => { load(); };
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [load]);
  useEffect(() => {
    const now = new Date();
    const tz = "Asia/Karachi";
    const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", hour12: false }).format(now));
    setGreeting(greetingFor(hour));
    setTodayLabel(new Intl.DateTimeFormat("en-GB", { timeZone: tz, weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(now));
  }, []);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="skeleton h-16 w-72" />
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">{[1, 2, 3, 4].map((i) => <div key={i} className="skeleton h-28" />)}</div>
        <div className="grid gap-6 lg:grid-cols-2"><div className="skeleton h-80" /><div className="skeleton h-80" /></div>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="card p-10 text-center">
        <AlertCircle className="mx-auto h-8 w-8 text-danger" />
        <p className="mt-3 font-bold text-primary">{error}</p>
        <button onClick={() => { setLoading(true); load(); }} className="btn btn-primary mt-5">Try again</button>
      </div>
    );
  }

  const profile = data?.profile || {};
  const firstName = (profile.name || user?.name || "").split(" ")[0] || "there";
  const batch = data?.batch;
  const bootcamp = data?.bootcamp;
  const mentors: any[] = data?.mentors || [];
  const attendance = data?.attendance || { items: [], counts: {}, total: 0, rate: 0 };
  const assignments: any[] = data?.assignments || [];
  const projects: any[] = data?.projects || [];
  const announcements: any[] = data?.announcements || [];
  const policy = data?.policy || {};
  const shift = data?.shift || {};
  const campus = data?.campus;
  const timezone = policy.timezone || "Asia/Karachi";

  const submittedCount = assignments.filter((a) => a.submission).length;
  const pendingAssignments = assignments.filter((a) => !a.submission);
  const upcoming = [...pendingAssignments].sort((a, b) => {
    const da = a.dueDate ? new Date(a.dueDate).getTime() : Number.MAX_SAFE_INTEGER;
    const db = b.dueDate ? new Date(b.dueDate).getTime() : Number.MAX_SAFE_INTEGER;
    return da - db;
  }).slice(0, 4);
  const gradedAssignments = assignments.filter((a) => a.submission?.status === "graded").length;

  const projectProgress = projects.length
    ? Math.round(projects.reduce((sum, p) => {
        if (p.status === "completed") return sum + 100;
        const ms = p.milestones || [];
        const done = ms.filter((m: any) => m.done).length;
        const base = PROGRESS_ORDER.indexOf(p.status) / (PROGRESS_ORDER.length - 1);
        return sum + (ms.length ? Math.round((done / ms.length) * 100) : Math.round(base * 100));
      }, 0) / projects.length)
    : 0;

  const stats = [
    { label: "Attendance rate", value: attendance.rate ?? 0, suffix: "%", icon: CalendarCheck, tone: "bg-[#075B49]/10 text-[#075B49] dark:text-[#7FC1EA]", href: "/student/attendance" },
    { label: "Assignments submitted", value: submittedCount, suffix: `/${assignments.length}`, icon: ClipboardList, tone: "bg-[#F5C45E]/15 text-[#96600F] dark:text-[#F8D488]", href: "/student/assignments" },
    { label: "Academic average", value: data?.academicAvg ?? 0, suffix: data?.academicAvg != null ? "%" : "", icon: TrendingUp, tone: "bg-[#0879D5]/12 text-[#065E9E] dark:text-[#BFE0F5]", href: "/student/attendance" },
    { label: "Project progress", value: projectProgress, suffix: "%", icon: FolderKanban, tone: "bg-[#16A36A]/12 text-[#08745B] dark:text-[#B9E5D5]", href: "/student/projects" },
  ];

  return (
    <div className="space-y-6 sm:space-y-7">
      {/* Greeting hero */}
      <div className="dash-hero relative overflow-hidden rounded-[1.85rem] p-5 text-white shadow-[0_30px_70px_-32px_rgba(6,78,59,0.75)] sm:p-8">
        <div className="pointer-events-none absolute inset-0 bg-grid opacity-15" aria-hidden="true" />
        <div className="pointer-events-none absolute inset-0 bg-dots opacity-20" aria-hidden="true" />
        <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-[#F5C45E]/30 blur-3xl animate-blob" aria-hidden="true" />
        <div className="pointer-events-none absolute -bottom-20 -left-12 h-56 w-56 rounded-full bg-royal/40 blur-3xl animate-blob" style={{ animationDelay: "-6s" }} aria-hidden="true" />
        <div className="relative flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <span className="dash-chip"><Sparkles className="h-3.5 w-3.5 text-[#F8D488]" /> {todayLabel || "Student Portal"}</span>
            <h2 className="mt-3 font-display text-[1.75rem] font-extrabold leading-tight tracking-[-0.03em] sm:text-[2.35rem]">
              {greeting}, {firstName}<span className="text-[#F8D488]">.</span>
            </h2>
            <p className="mt-2 max-w-xl text-sm text-white/80">
              {batch ? <>You are in <strong className="font-semibold text-white">{batch.name}</strong>{bootcamp?.name ? <> · {bootcamp.name}</> : null}.</> : "Welcome to your learning portal."}
            </p>
          </div>
          {policy.shiftStartLabel && (
            <div className="inline-flex items-center gap-2 rounded-2xl border border-white/20 bg-white/10 px-4 py-2.5 text-xs font-semibold text-white/90 backdrop-blur">
              <Clock className="h-4 w-4 text-[#F8D488]" /> Today&apos;s shift: <span className="text-white">{policy.shiftStartLabel} – {policy.shiftEndLabel}</span>
            </div>
          )}
        </div>
      </div>

      {/* Stat cards */}
      <StaggerGroup className="grid grid-cols-2 gap-3.5 lg:grid-cols-4 sm:gap-4">
        {stats.map((s) => (
          <StaggerItem key={s.label} className="h-full">
            <Link href={s.href} className="card card-hover group relative flex h-full flex-col overflow-hidden p-4 sm:p-5">
              <span className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-royal via-royal/60 to-accent opacity-0 transition-opacity duration-300 group-hover:opacity-100" aria-hidden="true" />
              <span className={`flex h-10 w-10 items-center justify-center rounded-xl shadow-sm ring-1 ring-black/5 transition-transform duration-300 group-hover:scale-110 ${s.tone}`}><s.icon className="h-5 w-5" /></span>
              <p className="mt-3.5 font-display text-[1.65rem] font-extrabold leading-none tracking-tight text-primary">
                {data?.academicAvg == null && s.label === "Academic average" ? <span className="text-lg text-muted">—</span> : <><CountUp value={s.value} /><span className="text-base font-bold text-muted">{s.suffix}</span></>}
              </p>
              <p className="mt-1.5 text-xs font-medium leading-snug text-muted sm:text-[13px]">{s.label}</p>
            </Link>
          </StaggerItem>
        ))}
      </StaggerGroup>

      {/* Attendance scanner: the student scans the QR displayed by HR. */}
      <Link
        href="/student/attendance#scan-qr"
        className="group relative flex flex-col gap-4 overflow-hidden rounded-[1.6rem] bg-gradient-to-br from-[#075B49] via-[#075B49] to-[#08745B] p-5 text-white shadow-[0_24px_50px_-24px_rgba(6,78,59,0.8)] transition motion-safe:hover:-translate-y-0.5 sm:flex-row sm:items-center sm:justify-between sm:p-6"
        aria-label="Open attendance QR scanner"
      >
        <span className="pointer-events-none absolute -right-10 -top-10 h-36 w-36 rounded-full bg-white/10 blur-2xl" aria-hidden="true" />
        <span className="relative flex items-start gap-3.5">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white text-[#075B49] shadow-sm">
            <QrCode className="h-6 w-6" aria-hidden="true" />
          </span>
          <span>
            <span className="block text-[11px] font-bold uppercase tracking-[0.14em] text-white/65">Attendance QR Scanner</span>
            <span className="mt-0.5 block font-display text-lg font-extrabold tracking-tight">Scan the QR shown by HR</span>
            <span className="mt-1 flex items-center gap-1.5 text-xs leading-relaxed text-white/75">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Only HR can scan it. Open it when you arrive and when you leave.
            </span>
          </span>
        </span>
        <span className="relative inline-flex shrink-0 items-center gap-1.5 self-start rounded-full bg-white px-4 py-2.5 text-sm font-bold text-[#075B49] transition group-hover:gap-2.5 sm:self-center">
          Open scanner <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </span>
      </Link>

      <div className="grid gap-6 lg:grid-cols-[1.02fr_0.98fr]">
        <div className="space-y-4">
          {policy.manualAttendanceEnabled !== false && <CheckInCard onUpdate={load} />}
          {/* Today's class */}
          <div className="card p-5 sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="icon-tile h-10 w-10 rounded-xl"><GraduationCap className="h-5 w-5" /></span>
                <div>
                  <h3 className="font-display text-[16px] font-bold text-primary">Today&apos;s class</h3>
                  <p className="text-xs text-muted">{batch ? `${batch.name}${batch.code ? ` · ${batch.code}` : ""}` : "No active batch yet"}</p>
                </div>
              </div>
              <span className={`badge ${shift.inShift ? "bg-[#16A36A]/12 text-[#08745B] dark:text-[#B9E5D5]" : "bg-light-blue text-royal-dark dark:text-royal"}`}>
                {shift.inShift ? "In progress" : shift.isLate ? "Shift window open" : "Upcoming"}
              </span>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="rounded-2xl bg-light-blue/55 p-4">
                <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted"><Clock className="h-3.5 w-3.5" /> Daily shift</p>
                <p className="mt-1.5 font-display text-lg font-extrabold text-primary">{policy.shiftStartLabel || "5:00 PM"} – {policy.shiftEndLabel || "11:00 PM"}</p>
                <p className="mt-0.5 text-xs text-muted">{timezone} · grace {policy.graceMinutes ?? 15} min</p>
              </div>
              <div className="rounded-2xl bg-light-blue/55 p-4">
                <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted"><MapPin className="h-3.5 w-3.5" /> Campus</p>
                <p className="mt-1.5 font-display text-lg font-extrabold text-primary">{campus?.name || policy.campusName || "Shared by staff"}</p>
                <p className="mt-0.5 text-xs text-muted">{campus?.city ? `${campus.city}${campus.address ? ` · ${campus.address}` : ""}` : "Campus details are shared by the team."}</p>
              </div>
            </div>
            {policy.geofenceEnabled && <p className="mt-3 text-xs text-muted">Check-in and check-out need your location inside the {campus?.name || "campus"} geofence.</p>}
          </div>
        </div>

        {/* Bootcamp card */}
        <div className="card flex h-full flex-col p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="icon-tile h-10 w-10 rounded-xl"><BookOpen className="h-5 w-5" /></span>
              <div>
                <h3 className="font-display text-[16px] font-bold text-primary">My bootcamp</h3>
                <p className="text-xs text-muted">Program, batch and academic progress</p>
              </div>
            </div>
          </div>

          {!batch ? (
            <div className="mt-5 flex flex-1 flex-col items-center justify-center rounded-2xl border border-dashed border-border p-8 text-center">
              <BookOpen className="h-7 w-7 text-royal" />
              <p className="mt-3 font-bold text-primary">No active enrollment yet</p>
              <p className="mt-1 max-w-xs text-sm text-muted">Once admissions enrolls you in a batch, your bootcamp, mentor and schedule will appear here.</p>
              <Link href="/apply" className="btn btn-secondary btn-sm mt-4">View application page</Link>
            </div>
          ) : (
            <>
              <div className="mt-5 rounded-2xl bg-gradient-to-br from-[#075B49] via-[#08745B] to-[#08745B] p-5 text-white">
                <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-white/70">{bootcamp?.name || "Bootcamp"}</p>
                <p className="mt-1.5 font-display text-xl font-extrabold">{batch.name}</p>
                <div className="mt-3 flex flex-wrap gap-2 text-[11.5px] text-white/85">
                  <span className="rounded-full bg-white/12 px-2.5 py-1">{batch.code}</span>
                  {batch.startDate && <span className="rounded-full bg-white/12 px-2.5 py-1">Starts {new Date(batch.startDate).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</span>}
                  {batch.endDate && <span className="rounded-full bg-white/12 px-2.5 py-1">Ends {new Date(batch.endDate).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</span>}
                  <span className="rounded-full bg-white/12 px-2.5 py-1 capitalize">{batch.status}</span>
                </div>
              </div>

              <div className="mt-5">
                <div className="flex items-center justify-between text-sm">
                  <span className="flex items-center gap-1.5 font-semibold text-primary"><TrendingUp className="h-4 w-4 text-royal" /> Academic progress</span>
                  <span className="font-display text-base font-extrabold text-primary">{data?.academicAvg != null ? `${data.academicAvg}%` : "—"}</span>
                </div>
                <div className="mt-2.5 h-2.5 overflow-hidden rounded-full bg-light-blue">
                  <motion.div className="h-full rounded-full bg-gradient-to-r from-[#075B49] via-[#08745B] to-[#F5C45E]" initial={reduce ? { width: `${data?.academicAvg ?? 0}%` } : { width: 0 }} animate={{ width: `${data?.academicAvg ?? 0}%` }} transition={{ duration: 1.1, ease: EASE }} />
                </div>
                <div className="mt-2 flex flex-wrap gap-x-4 text-xs text-muted">
                  <span>{gradedAssignments} graded assignment{gradedAssignments === 1 ? "" : "s"}</span>
                  <span>{data?.results?.length || 0} result{(data?.results?.length || 0) === 1 ? "" : "s"} recorded</span>
                </div>
              </div>

              <div className="mt-5 border-t border-border pt-4">
                <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.14em] text-muted"><Users className="h-3.5 w-3.5" /> Your mentor{mentors.length > 1 ? "s" : ""}</p>
                {mentors.length === 0 ? (
                  <p className="mt-2 text-sm text-muted">Mentor details will appear once a mentor is assigned to your batch.</p>
                ) : (
                  <div className="mt-3 space-y-2.5">
                    {mentors.map((m) => (
                      <div key={m._id} className="flex items-center gap-3 rounded-xl border border-border bg-bg/50 px-3.5 py-3">
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#F5C45E] to-[#F5C45E] text-xs font-extrabold text-[#075B49]">{m.name?.split(" ").map((w: string) => w[0]).slice(0, 2).join("").toUpperCase()}</span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-primary">{m.name}</p>
                          <p className="truncate text-xs text-muted">{m.profile?.designation || "Mentor"}{m.profile?.department ? ` · ${m.profile.department}` : ""}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Assignments + Announcements */}
      <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
        <div className="card p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="icon-tile h-10 w-10 rounded-xl"><ClipboardList className="h-5 w-5" /></span>
              <div>
                <h3 className="font-display text-[16px] font-bold text-primary">Upcoming assignments</h3>
                <p className="text-xs text-muted">{pendingAssignments.length} pending · {submittedCount} submitted</p>
              </div>
            </div>
            <Link href="/student/assignments" className="text-sm font-semibold text-royal-dark hover:underline dark:text-royal">View all</Link>
          </div>
          {upcoming.length === 0 ? (
            <div className="mt-4 rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted">
              {assignments.length === 0 ? "No assignments have been published for your batch yet." : "All assignments are submitted. Great work!"}
            </div>
          ) : (
            <div className="mt-4 space-y-2.5">
              {upcoming.map((a) => {
                const meta = dueMeta(a.dueDate);
                return (
                  <Link key={a._id} href="/student/assignments" className="group flex items-center gap-3.5 rounded-2xl border border-border bg-bg/40 px-4 py-3.5 transition hover:border-royal/40 hover:bg-light-blue/45">
                    <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${meta.overdue ? "bg-[#DC4545]/12 text-[#DC4545]" : "bg-light-blue text-royal-dark dark:text-royal"}`}><ClipboardList className="h-4.5 w-4.5" /></span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-primary group-hover:text-royal-dark dark:group-hover:text-royal">{a.title}</p>
                      <p className="mt-0.5 text-xs text-muted">{a.dueDate ? new Date(a.dueDate).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "No deadline"} · {meta.label}</p>
                    </div>
                    <span className={`badge hidden sm:inline-flex ${meta.overdue ? "bg-[#DC4545]/12 text-[#B42323] dark:text-[#F3B4B4]" : meta.urgent ? "bg-[#F5C45E]/20 text-[#96600F] dark:text-[#F8D488]" : "bg-light-blue text-royal-dark dark:text-royal"}`}>{meta.label.split(" ")[0]}</span>
                    <ArrowRight className="h-4 w-4 shrink-0 text-muted transition-transform group-hover:translate-x-1" />
                  </Link>
                );
              })}
            </div>
          )}
        </div>

        <div className="card p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="icon-tile h-10 w-10 rounded-xl"><Bell className="h-5 w-5" /></span>
              <div>
                <h3 className="font-display text-[16px] font-bold text-primary">Announcements</h3>
                <p className="text-xs text-muted">Updates from your team</p>
              </div>
            </div>
          </div>
          {announcements.length === 0 ? (
            <p className="mt-4 rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted">No announcements yet.</p>
          ) : (
            <div className="mt-4 space-y-2.5">
              {announcements.slice(0, 4).map((n) => (
                <div key={n._id} className="rounded-2xl border border-border bg-bg/40 px-4 py-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-bold text-primary">{n.title}</p>
                    <span className="shrink-0 text-[10.5px] text-muted">{new Date(n.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</span>
                  </div>
                  <p className="mt-1 line-clamp-2 text-sm leading-relaxed text-muted">{n.body}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Calendar + Projects */}
      <div className="grid gap-6 lg:grid-cols-[1.05fr_0.95fr]">
        <AttendanceCalendar items={attendance.items || []} timezone={timezone} />
        <div className="card p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="icon-tile h-10 w-10 rounded-xl"><FolderKanban className="h-5 w-5" /></span>
              <div>
                <h3 className="font-display text-[16px] font-bold text-primary">Project progress</h3>
                <p className="text-xs text-muted">Milestones and evaluations</p>
              </div>
            </div>
            <Link href="/student/projects" className="text-sm font-semibold text-royal-dark hover:underline dark:text-royal">Open</Link>
          </div>
          {projects.length === 0 ? (
            <div className="mt-4 flex flex-col items-center justify-center rounded-2xl border border-dashed border-border p-8 text-center">
              <FolderKanban className="h-7 w-7 text-royal" />
              <p className="mt-3 text-sm font-bold text-primary">No project yet</p>
              <p className="mt-1 text-xs text-muted">Start your project from the Projects page and track it here.</p>
              <Link href="/student/projects" className="btn btn-secondary btn-sm mt-4">Start a project</Link>
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              {projects.slice(0, 3).map((p) => {
                const ms = p.milestones || [];
                const done = ms.filter((m: any) => m.done).length;
                const pct = p.status === "completed" ? 100 : ms.length ? Math.round((done / ms.length) * 100) : Math.round((PROGRESS_ORDER.indexOf(p.status) / (PROGRESS_ORDER.length - 1)) * 100);
                return (
                  <div key={p._id} className="rounded-2xl border border-border bg-bg/40 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-bold text-primary">{p.title}</p>
                      <span className={`badge ${STATUS_CHIP[p.status] || "bg-light-blue text-royal"}`}>{STATUS_LABEL[p.status] || p.status}</span>
                    </div>
                    <div className="mt-3 flex items-center gap-3">
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-light-blue">
                        <motion.div className="h-full rounded-full bg-gradient-to-r from-[#075B49] to-[#08745B]" initial={reduce ? { width: `${pct}%` } : { width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 0.9, ease: EASE }} />
                      </div>
                      <span className="text-xs font-bold tabular-nums text-primary">{pct}%</span>
                    </div>
                    <p className="mt-2 text-[11.5px] text-muted">{ms.length ? `${done}/${ms.length} milestones done` : "Milestones are added by your mentor"}{typeof p.score === "number" ? ` · Score ${p.score}` : ""}</p>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Bottom: attendance quick link & recently graded */}
      <Reveal>
        <div className="grid gap-4 sm:grid-cols-3">
          <Link href="/student/assignments" className="card card-hover group flex items-center gap-3.5 p-4">
            <span className="icon-tile h-10 w-10 rounded-xl"><ClipboardList className="h-5 w-5" /></span>
            <div className="min-w-0 flex-1"><p className="text-sm font-bold text-primary">Assignments</p><p className="truncate text-xs text-muted">{pendingAssignments.length} pending</p></div>
            <ArrowRight className="h-4 w-4 text-muted transition-transform group-hover:translate-x-1" />
          </Link>
          <Link href="/student/attendance" className="card card-hover group flex items-center gap-3.5 p-4">
            <span className="icon-tile h-10 w-10 rounded-xl"><CalendarCheck className="h-5 w-5" /></span>
            <div className="min-w-0 flex-1"><p className="text-sm font-bold text-primary">Attendance</p><p className="truncate text-xs text-muted">{attendance.rate ?? 0}% overall · corrections</p></div>
            <ArrowRight className="h-4 w-4 text-muted transition-transform group-hover:translate-x-1" />
          </Link>
          <Link href="/student/projects" className="card card-hover group flex items-center gap-3.5 p-4">
            <span className="icon-tile h-10 w-10 rounded-xl"><Award className="h-5 w-5" /></span>
            <div className="min-w-0 flex-1"><p className="text-sm font-bold text-primary">Projects</p><p className="truncate text-xs text-muted">{projects.length} project{projects.length === 1 ? "" : "s"}</p></div>
            <ArrowRight className="h-4 w-4 text-muted transition-transform group-hover:translate-x-1" />
          </Link>
        </div>
      </Reveal>
    </div>
  );
}
