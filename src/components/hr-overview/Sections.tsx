"use client";
import Link from "next/link";
import {
  Activity, AlertTriangle, ArrowRight, Award, Ban, BarChart3, BookOpen, Briefcase, CloudUpload, Database,
  CalendarDays, CheckCircle2, ClipboardCheck, ClipboardList, FileText, Fingerprint,
  GraduationCap, History, Inbox, Layers, Mail, MonitorSmartphone, QrCode, Server, ShieldCheck,
  Sparkles, Trophy, UserCheck, UserPlus, Users, UserX,
} from "@/components/icons";
import { Reveal, StaggerGroup, StaggerItem } from "@/components/motion/Reveal";
import {
  arr, Avatar, cardCls, EmptyState, fmtDate, fmtDateTime, focusCls, hasNum, num, Panel,
  pct, pretty, SectionHeader, StatCard, StatusPill, str, sysStatus, timeAgo,
  type IconType, type OverviewData,
} from "./shared";

/* ------------------------------------------------------------------ */
/* 4 · People & Community                                              */
/* ------------------------------------------------------------------ */
export function PeopleSection({ people }: { people: OverviewData["people"] }) {
  const p = people ?? {};
  const recent = arr(p.recentRegistrations).slice(0, 6);
  const stats: Array<{ label: string; value: number | null; caption: string; icon: IconType; accent: "emerald" | "gold" | "danger" | "mint" }> = [
    { label: "Total Students", value: hasNum(p.totalStudents) ? num(p.totalStudents) : null, caption: "All student accounts", icon: Users, accent: "emerald" },
    { label: "Active Students", value: hasNum(p.activeStudents) ? num(p.activeStudents) : null, caption: "Currently active", icon: UserCheck, accent: "emerald" },
    { label: "New in 30 Days", value: hasNum(p.newRegistrations30d) ? num(p.newRegistrations30d) : null, caption: "Recent registrations", icon: Sparkles, accent: "gold" },
    { label: "Pending Verification", value: hasNum(p.pendingVerification) ? num(p.pendingVerification) : null, caption: "Waiting to be verified", icon: Inbox, accent: "gold" },
    { label: "Suspended", value: hasNum(p.suspended) ? num(p.suspended) : null, caption: "Access paused", icon: Ban, accent: "danger" },
    { label: "Deactivated", value: hasNum(p.deactivated) ? num(p.deactivated) : null, caption: "Removed from active lists", icon: UserX, accent: "mint" },
    { label: "Staff", value: hasNum(p.staff) ? num(p.staff) : null, caption: "Team members", icon: Briefcase, accent: "mint" },
    { label: "Mentors", value: hasNum(p.mentors) ? num(p.mentors) : null, caption: "Guiding students", icon: GraduationCap, accent: "gold" },
  ];
  return (
    <section aria-label="People and community">
      <SectionHeader eyebrow="Community" title="People & Community" subtitle="Everyone learning, teaching and running the platform." href="/hr/users" hrefLabel="Manage people" />
      <div className="grid gap-4 lg:grid-cols-3">
        <StaggerGroup className="grid grid-cols-2 gap-3.5 sm:gap-4 lg:col-span-2" stagger={0.05}>
          {stats.map((s) => (
            <StaggerItem key={s.label} className="h-full">
              <StatCard {...s} href="/hr/users" />
            </StaggerItem>
          ))}
        </StaggerGroup>
        <Reveal delay={0.06}>
          <Panel className="h-full">
            <h3 className="font-display text-[15px] font-bold text-[#26342F] dark:text-[#EDF6F0]">Recent registrations</h3>
            <p className="mb-3 text-xs text-[#74817B] dark:text-[#A9BDB2]">Newest people on the platform</p>
            {recent.length === 0 ? (
              <EmptyState title="No registrations yet" hint="New sign-ups will appear here." />
            ) : (
              <ul className="divide-y divide-[#E4EAE5]/70 dark:divide-white/[0.06]">
                {recent.map((r, i) => (
                  <li key={str(r.id, String(i))}>
                    <Link href="/hr/users" className={`flex items-center gap-3 rounded-2xl px-2 py-2.5 transition hover:bg-[#EDF6F0] dark:hover:bg-white/[0.04] ${focusCls}`} aria-label={`${str(r.name, "New user")}, ${pretty(r.role) || "member"}, registered ${fmtDate(r.createdAt)}. Open people.`}>
                      <Avatar name={r.name} avatarUrl={r.avatarUrl} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-bold text-[#26342F] dark:text-[#EDF6F0]">{str(r.name, "Unnamed user")}</span>
                        <span className="block truncate text-xs text-[#74817B] dark:text-[#A9BDB2]">
                          {[pretty(r.role), str(r.email), fmtDate(r.createdAt)].filter(Boolean).join(" · ")}
                        </span>
                      </span>
                      {str(r.status) && <StatusPill status={r.status} />}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </Reveal>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* 5 · Academic Performance + 6 · Bootcamp Spotlight                   */
/* ------------------------------------------------------------------ */
type Bootcamp = NonNullable<NonNullable<OverviewData["academic"]>["bootcamps"]>[number];

function CapacityBar({ enrolled, capacity }: { enrolled: number; capacity: number }) {
  const fill = capacity > 0 ? Math.min(100, Math.round((enrolled / capacity) * 100)) : null;
  if (fill === null) {
    return <p className="text-xs text-[#74817B] dark:text-[#A9BDB2]">{enrolled.toLocaleString()} enrolled · capacity not set</p>;
  }
  return (
    <div>
      <div className="flex items-center justify-between text-xs">
        <span className="font-semibold text-[#74817B] dark:text-[#A9BDB2]">{enrolled.toLocaleString()} / {capacity.toLocaleString()} seats</span>
        <span className="font-bold text-[#087A60] dark:text-[#F2D58A]">{fill}% full</span>
      </div>
      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-[#EDF6F0] dark:bg-white/[0.07]" role="progressbar" aria-valuenow={fill} aria-valuemin={0} aria-valuemax={100} aria-label={`Capacity ${fill}% full`}>
        <div className="h-full rounded-full bg-gradient-to-r from-[#087A60] to-[#E5B94F] transition-[width] duration-700 motion-reduce:transition-none" style={{ width: `${fill}%` }} />
      </div>
    </div>
  );
}

export function AcademicSection({ academic }: { academic: OverviewData["academic"] }) {
  const a = academic ?? {};
  const bootcamps = arr(a.bootcamps);
  const utilization = pct(a.capacityUtilization) ??
    (num(a.capacity) > 0 ? Math.round((num(a.activeEnrollments ?? a.totalEnrollments) / num(a.capacity)) * 1000) / 10 : null);
  const stats: Array<{ label: string; value: number | null; caption: string; icon: IconType; href: string; accent: "emerald" | "gold" | "mint"; suffix?: string }> = [
    { label: "Bootcamps", value: hasNum(a.totalBootcamps) ? num(a.totalBootcamps) : null, caption: `${num(a.activeBootcamps)} active now`, icon: BookOpen, href: "/hr/bootcamps", accent: "emerald" },
    { label: "Batches", value: hasNum(a.totalBatches) ? num(a.totalBatches) : null, caption: `${num(a.activeBatches)} active now`, icon: Layers, href: "/hr/batches", accent: "mint" },
    { label: "Enrollments", value: hasNum(a.totalEnrollments) ? num(a.totalEnrollments) : null, caption: `${num(a.activeEnrollments)} active enrollments`, icon: ClipboardList, href: "/hr/batches", accent: "emerald" },
    { label: "Capacity Used", value: utilization === null ? null : Math.round(utilization), suffix: "%", caption: num(a.capacity) > 0 ? `of ${num(a.capacity).toLocaleString()} seats` : "Capacity not set yet", icon: Trophy, href: "/hr/bootcamps", accent: "gold" },
    { label: "Assignments", value: hasNum(a.assignmentsPublished) ? num(a.assignmentsPublished) : null, caption: "Published to students", icon: FileText, href: "/hr/assignments", accent: "mint" },
    { label: "Quizzes", value: hasNum(a.quizCount) ? num(a.quizCount) : null, caption: "Quizzes created", icon: ClipboardCheck, href: "/hr/quizzes", accent: "emerald" },
    { label: "Certificates", value: hasNum(a.certificatesIssued) ? num(a.certificatesIssued) : null, caption: "Issued so far", icon: Award, href: "/hr/certificates", accent: "gold" },
    { label: "Active Batches", value: hasNum(a.activeBatches) ? num(a.activeBatches) : null, caption: "Running right now", icon: CalendarDays, href: "/hr/batches", accent: "mint" },
  ];
  return (
    <section aria-label="Academic performance">
      <SectionHeader eyebrow="Academics" title="Academic Performance" subtitle="Programs, batches, enrollments and learning output." href="/hr/bootcamps" hrefLabel="Manage bootcamps" />
      <StaggerGroup className="grid grid-cols-2 gap-3.5 sm:gap-4 lg:grid-cols-4" stagger={0.05}>
        {stats.map((s) => (
          <StaggerItem key={s.label} className="h-full"><StatCard {...s} /></StaggerItem>
        ))}
      </StaggerGroup>

      <Reveal className="mt-4">
        <Panel>
          <h3 className="font-display text-[15px] font-bold text-[#26342F] dark:text-[#EDF6F0]">Bootcamp overview</h3>
          <p className="mb-4 text-xs text-[#74817B] dark:text-[#A9BDB2]">Enrollment and capacity across every program</p>
          {bootcamps.length === 0 ? (
            <EmptyState title="No bootcamps yet" hint="Create your first bootcamp and it will appear here with live enrollment." />
          ) : (
            <ul className="divide-y divide-[#E4EAE5]/70 dark:divide-white/[0.06]">
              {bootcamps.map((b: Bootcamp, i: number) => (
                <li key={str(b.id, String(i))} className="grid items-center gap-3 py-3.5 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_auto]">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#DDEFE7] text-[#075443] dark:bg-[#087A60]/25 dark:text-[#DDEFE7]" aria-hidden="true">
                      <BookOpen className="h-5 w-5" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-[#26342F] dark:text-[#EDF6F0]">{str(b.name, "Unnamed bootcamp")}</p>
                      <p className="truncate text-xs text-[#74817B] dark:text-[#A9BDB2]">
                        {num(b.activeBatches)} of {num(b.batchCount)} batches active
                        {b.nextDate ? ` · next ${fmtDate(b.nextDate)}` : ""}
                      </p>
                    </div>
                  </div>
                  <CapacityBar enrolled={num(b.enrolled)} capacity={num(b.capacity)} />
                  {str(b.status) ? <StatusPill status={b.status} /> : <span />}
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </Reveal>
    </section>
  );
}

export function SpotlightSection({ academic }: { academic: OverviewData["academic"] }) {
  const bootcamps = arr(academic?.bootcamps).slice(0, 6);
  return (
    <section aria-label="Bootcamp performance spotlight">
      <SectionHeader eyebrow="Spotlight" title="Bootcamp Performance Spotlight" subtitle="Each program at a glance — batches, enrollment and what is next." href="/hr/bootcamps" hrefLabel="All bootcamps" />
      {bootcamps.length === 0 ? (
        <Panel><EmptyState title="Nothing to spotlight yet" hint="Bootcamps will be highlighted here once programs are created." /></Panel>
      ) : (
        <StaggerGroup className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" stagger={0.06}>
          {bootcamps.map((b: Bootcamp, i: number) => (
            <StaggerItem key={str(b.id, String(i))} className="h-full">
              <Link
                href="/hr/bootcamps"
                aria-label={`${str(b.name, "Bootcamp")}: ${num(b.enrolled)} enrolled, ${num(b.activeBatches)} active batches. Open bootcamps.`}
                className={`${cardCls} group relative flex h-full flex-col overflow-hidden p-5 transition duration-300 hover:-translate-y-1 hover:shadow-[0_28px_55px_-28px_rgba(7,84,67,0.5)] ${focusCls}`}
              >
                <span aria-hidden="true" className="pointer-events-none absolute -right-10 -top-10 h-28 w-28 rounded-full bg-[#EDF6F0] transition-transform duration-500 group-hover:scale-125 dark:bg-white/[0.04]" />
                <span aria-hidden="true" className="pointer-events-none absolute inset-x-5 top-0 h-[3px] rounded-b-full bg-gradient-to-r from-[#087A60] via-[#E5B94F] to-transparent" />
                <span className="relative flex items-start justify-between gap-3">
                  <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-[#087A60] to-[#075443] text-white shadow-[0_12px_24px_-12px_rgba(7,84,67,0.8)]" aria-hidden="true">
                    <GraduationCap className="h-5 w-5" />
                  </span>
                  {str(b.status) && <StatusPill status={b.status} />}
                </span>
                <span className="relative mt-4 block font-display text-base font-extrabold tracking-tight text-[#26342F] dark:text-[#EDF6F0]">{str(b.name, "Unnamed bootcamp")}</span>
                {str(b.description) && (
                  <span className="relative mt-1 line-clamp-2 block text-[13px] leading-relaxed text-[#74817B] dark:text-[#A9BDB2]">{str(b.description)}</span>
                )}
                <span className="relative mt-4 grid grid-cols-3 gap-2 text-center">
                  {[
                    { v: num(b.enrolled), l: "Enrolled" },
                    { v: num(b.activeBatches), l: "Active batches" },
                    { v: num(b.batchCount), l: "All batches" },
                  ].map((m) => (
                    <span key={m.l} className="rounded-2xl bg-[#EDF6F0] px-2 py-2.5 dark:bg-white/[0.04]">
                      <span className="block font-display text-base font-extrabold tabular-nums text-[#075443] dark:text-[#F2D58A]">{m.v.toLocaleString()}</span>
                      <span className="block text-[10px] font-bold uppercase tracking-wide text-[#74817B] dark:text-[#A9BDB2]">{m.l}</span>
                    </span>
                  ))}
                </span>
                <span className="relative mt-4 block"><CapacityBar enrolled={num(b.enrolled)} capacity={num(b.capacity)} /></span>
                <span className="relative mt-4 flex items-center justify-between text-xs font-bold text-[#087A60] dark:text-[#F2D58A]">
                  <span>{b.nextDate ? `Next: ${fmtDate(b.nextDate)}` : "View program"}</span>
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
                </span>
              </Link>
            </StaggerItem>
          ))}
        </StaggerGroup>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* 7 · What's Happening + 8 · Needs Your Attention                     */
/* ------------------------------------------------------------------ */
function activityIcon(type?: string | null): IconType {
  const t = str(type).toLowerCase();
  if (t.includes("attendance") || t.includes("check")) return QrCode;
  if (t.includes("certif")) return Award;
  if (t.includes("assign") || t.includes("quiz")) return FileText;
  if (t.includes("application") || t.includes("enroll")) return ClipboardList;
  if (t.includes("bootcamp") || t.includes("batch")) return BookOpen;
  if (t.includes("user") || t.includes("regist") || t.includes("people")) return UserPlus;
  if (t.includes("security") || t.includes("login") || t.includes("auth")) return ShieldCheck;
  return Activity;
}

export function ActivityAttentionSection({
  activity, attention,
}: { activity: OverviewData["activity"]; attention: OverviewData["attention"] }) {
  const events = arr(activity).slice(0, 8);
  const items = arr(attention).slice(0, 8);
  const sevTone = (sev?: string | null) => {
    const s = str(sev).toLowerCase();
    if (["critical", "high", "urgent", "error"].includes(s))
      return { chip: "bg-[#C0453E]/10 text-[#A83A34] dark:bg-[#C0453E]/20 dark:text-[#F0B8B4]", dot: "#C0453E", label: pretty(sev) || "High" };
    if (["medium", "warning", "moderate"].includes(s))
      return { chip: "bg-[#F2D58A]/50 text-[#7A5808] dark:bg-[#E5B94F]/20 dark:text-[#F2D58A]", dot: "#E5B94F", label: pretty(sev) || "Medium" };
    return { chip: "bg-[#DDEFE7] text-[#075443] dark:bg-[#087A60]/25 dark:text-[#DDEFE7]", dot: "#087A60", label: pretty(sev) || "Info" };
  };
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Reveal>
        <section aria-label="What's happening" className={`${cardCls} h-full p-5 sm:p-6`}>
          <SectionHeader eyebrow="Live feed" title="What’s Happening" subtitle="Recent activity across the platform." href="/hr/audit" hrefLabel="View All" />
          {events.length === 0 ? (
            <EmptyState title="No recent activity" hint="Actions across the platform will show up here as they happen." />
          ) : (
            <ol className="relative space-y-1 before:absolute before:bottom-3 before:left-[19px] before:top-3 before:w-px before:bg-[#E4EAE5] dark:before:bg-white/10">
              {events.map((e, i) => {
                const Icon = activityIcon(e.type);
                const body = (
                  <>
                    <span className="relative z-10 flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#E4EAE5] bg-[#EDF6F0] text-[#087A60] dark:border-white/10 dark:bg-[#0C241C] dark:text-[#F2D58A]" aria-hidden="true">
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="min-w-0 flex-1 py-1">
                      <span className="block text-sm font-semibold leading-snug text-[#26342F] dark:text-[#EDF6F0]">{str(e.description, pretty(e.type) || "Platform activity")}</span>
                      <span className="mt-0.5 block text-xs text-[#74817B] dark:text-[#A9BDB2]">
                        {[str(e.actor), timeAgo(e.createdAt) || fmtDateTime(e.createdAt)].filter(Boolean).join(" · ")}
                      </span>
                    </span>
                  </>
                );
                return (
                  <li key={str(e.id, String(i))}>
                    {str(e.href) ? (
                      <Link href={str(e.href)} className={`flex gap-3 rounded-2xl px-1.5 py-1.5 transition hover:bg-[#EDF6F0]/70 dark:hover:bg-white/[0.03] ${focusCls}`}>{body}</Link>
                    ) : (
                      <div className="flex gap-3 px-1.5 py-1.5">{body}</div>
                    )}
                  </li>
                );
              })}
            </ol>
          )}
        </section>
      </Reveal>

      <Reveal delay={0.06}>
        <section aria-label="Needs your attention" className={`${cardCls} h-full p-5 sm:p-6`}>
          <SectionHeader eyebrow="Action needed" title="Needs Your Attention" subtitle="Things waiting on an HR decision." />
          {items.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-[#DDEFE7] bg-[#EDF6F0]/70 px-6 py-10 text-center dark:border-white/10 dark:bg-white/[0.03]">
              <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[#DDEFE7] text-[#087A60] dark:bg-[#087A60]/25 dark:text-[#DDEFE7]" aria-hidden="true">
                <CheckCircle2 className="h-6 w-6" />
              </span>
              <p className="font-display text-base font-extrabold text-[#26342F] dark:text-[#EDF6F0]">All clear</p>
              <p className="mt-1 max-w-xs text-xs leading-relaxed text-[#74817B] dark:text-[#A9BDB2]">Nothing needs your attention right now. New items will appear here.</p>
            </div>
          ) : (
            <ul className="space-y-2.5">
              {items.map((it, i) => {
                const sev = sevTone(it.severity);
                const body = (
                  <>
                    <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: sev.dot }} aria-hidden="true" />
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-[#26342F] dark:text-[#EDF6F0]">{str(it.title, "Needs review")}</span>
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide ${sev.chip}`}>{sev.label}</span>
                      </span>
                      {str(it.description) && <span className="mt-0.5 block text-[13px] leading-relaxed text-[#74817B] dark:text-[#A9BDB2]">{str(it.description)}</span>}
                      {it.createdAt && <span className="mt-1 block text-xs text-[#74817B] dark:text-[#A9BDB2]">{timeAgo(it.createdAt) || fmtDateTime(it.createdAt)}</span>}
                    </span>
                    {str(it.href) && <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-[#087A60] transition-transform group-hover:translate-x-1 dark:text-[#F2D58A]" aria-hidden="true" />}
                  </>
                );
                const cls = "group flex gap-3 rounded-2xl border border-[#E4EAE5] bg-[#F7F7F1]/70 p-4 transition hover:border-[#E5B94F]/60 hover:bg-[#EDF6F0]/70 dark:border-white/10 dark:bg-white/[0.03] dark:hover:bg-white/[0.05]";
                return (
                  <li key={str(it.id, String(i))}>
                    {str(it.href) ? (
                      <Link href={str(it.href)} aria-label={`${str(it.title, "Attention item")} (${sev.label}). Open.`} className={`${cls} ${focusCls}`}>{body}</Link>
                    ) : (
                      <div className={cls}>{body}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </Reveal>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 9 · Quick Action Command Panel                                      */
/* ------------------------------------------------------------------ */
const COMMAND_GROUPS: Array<{ title: string; actions: Array<{ label: string; desc: string; href: string; icon: IconType }> }> = [
  {
    title: "People",
    actions: [
      { label: "Add Student", desc: "Create a student account", href: "/hr/users?new=1", icon: UserPlus },
      { label: "Add Staff", desc: "Create a staff account", href: "/hr/users?new=1", icon: Briefcase },
      { label: "Add Mentor", desc: "Create a mentor account", href: "/hr/users?new=1", icon: GraduationCap },
      { label: "Manage Applications", desc: "Review and move applicants", href: "/hr/applications", icon: ClipboardList },
    ],
  },
  {
    title: "Academics",
    actions: [
      { label: "Create Bootcamp", desc: "Publish a new program", href: "/hr/bootcamps", icon: BookOpen },
      { label: "Create Batch", desc: "Open a new cohort", href: "/hr/batches", icon: Layers },
      { label: "Publish Assignment", desc: "Share work with students", href: "/hr/assignments", icon: FileText },
      { label: "Issue Certificate", desc: "Award completion", href: "/hr/certificates", icon: Award },
    ],
  },
  {
    title: "Operations",
    actions: [
      { label: "Display Attendance QR", desc: "Show the live QR for users to scan", href: "/hr/attendance?tab=qr-display", icon: QrCode },
      { label: "View Reports", desc: "Live platform reporting", href: "/hr/reports", icon: BarChart3 },
      { label: "Attendance", desc: "Records, policy and history", href: "/hr/attendance", icon: CalendarDays },
      { label: "Audit Trail", desc: "Who did what, and when", href: "/hr/audit", icon: History },
    ],
  },
];

export function CommandPanel() {
  return (
    <section aria-label="Quick action command panel">
      <SectionHeader eyebrow="Command panel" title="Quick Actions" subtitle="Everything you do most, one tap away." />
      <div className="grid gap-4 lg:grid-cols-3">
        {COMMAND_GROUPS.map((g, gi) => (
          <Reveal key={g.title} delay={gi * 0.06}>
            <Panel className="h-full">
              <h3 className="mb-3 flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-[0.16em] text-[#087A60] dark:text-[#F2D58A]">
                <span className="h-px w-5 bg-[#E5B94F]" aria-hidden="true" />{g.title}
              </h3>
              <ul className="space-y-2">
                {g.actions.map((a) => (
                  <li key={a.label}>
                    <Link
                      href={a.href}
                      className={`group flex items-center gap-3 rounded-2xl border border-[#E4EAE5] bg-[#F7F7F1]/60 p-3 transition duration-300 hover:-translate-y-0.5 hover:border-[#087A60]/35 hover:bg-[#EDF6F0] hover:shadow-[0_16px_32px_-20px_rgba(7,84,67,0.55)] dark:border-white/10 dark:bg-white/[0.03] dark:hover:bg-white/[0.05] ${focusCls}`}
                    >
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#DDEFE7] text-[#075443] transition group-hover:bg-[#087A60] group-hover:text-white dark:bg-[#087A60]/25 dark:text-[#DDEFE7]" aria-hidden="true">
                        <a.icon className="h-[18px] w-[18px]" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-bold text-[#26342F] dark:text-[#EDF6F0]">{a.label}</span>
                        <span className="block truncate text-xs text-[#74817B] dark:text-[#A9BDB2]">{a.desc}</span>
                      </span>
                      <ArrowRight className="h-4 w-4 shrink-0 text-[#74817B] transition-transform group-hover:translate-x-1 group-hover:text-[#087A60] dark:group-hover:text-[#F2D58A]" aria-hidden="true" />
                    </Link>
                  </li>
                ))}
              </ul>
            </Panel>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* 10 · System Health & Security                                       */
/* ------------------------------------------------------------------ */
export function SystemSection({ system, generatedAt }: { system: OverviewData["system"]; generatedAt?: string | null }) {
  const s = system ?? {};
  const rows: Array<{ label: string; desc: string; icon: IconType; value: unknown }> = [
    { label: "Database", desc: "Platform data store", icon: Database, value: s.database },
    { label: "Email Service", desc: "OTP and notification email", icon: Mail, value: s.email },
    { label: "Cloud Storage", desc: "Uploads and media files", icon: CloudUpload, value: s.cloudStorage },
    { label: "Background Jobs", desc: "Scheduled platform tasks", icon: Server, value: s.backgroundJobs },
  ];
  const events = arr(s.recentSecurityEvents).slice(0, 5);
  const dot = (key: string) =>
    key === "operational" ? "#087A60" : key === "configured" ? "#E5B94F" : key === "error" ? "#C0453E" : "#74817B";
  const chip = (key: string) =>
    key === "operational"
      ? "bg-[#DDEFE7] text-[#075443] dark:bg-[#087A60]/25 dark:text-[#DDEFE7]"
      : key === "configured"
        ? "bg-[#F2D58A]/50 text-[#7A5808] dark:bg-[#E5B94F]/20 dark:text-[#F2D58A]"
        : key === "error"
          ? "bg-[#C0453E]/10 text-[#A83A34] dark:bg-[#C0453E]/20 dark:text-[#F0B8B4]"
          : "bg-[#EDF6F0] text-[#74817B] dark:bg-white/[0.07] dark:text-[#A9BDB2]";

  return (
    <section aria-label="System health and security">
      <SectionHeader
        eyebrow="Platform"
        title="System Health & Security"
        subtitle={generatedAt ? `Status as reported by the server · updated ${fmtDateTime(generatedAt)} (Karachi).` : "Status as reported by the server."}
        href="/hr/security"
        hrefLabel="Security center"
      />
      <div className="grid gap-4 lg:grid-cols-3">
        <Reveal className="lg:col-span-2">
          <Panel className="h-full">
            <ul className="divide-y divide-[#E4EAE5]/70 dark:divide-white/[0.06]">
              {rows.map((r) => {
                const st = sysStatus(r.value);
                return (
                  <li key={r.label} className="flex items-center gap-3.5 py-3.5 first:pt-0 last:pb-0">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#EDF6F0] text-[#126B50] dark:bg-white/[0.05] dark:text-[#DDEFE7]" aria-hidden="true">
                      <r.icon className="h-5 w-5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-bold text-[#26342F] dark:text-[#EDF6F0]">{r.label}</span>
                      <span className="block truncate text-xs text-[#74817B] dark:text-[#A9BDB2]">{st.detail || r.desc}</span>
                    </span>
                    <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${chip(st.key)}`} aria-label={`${r.label}: ${st.label}`}>
                      <span className="h-2 w-2 rounded-full" style={{ background: dot(st.key) }} aria-hidden="true" />
                      {st.label}
                    </span>
                  </li>
                );
              })}
              <li className="flex items-center gap-3.5 py-3.5 last:pb-0">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#EDF6F0] text-[#126B50] dark:bg-white/[0.05] dark:text-[#DDEFE7]" aria-hidden="true">
                  <MonitorSmartphone className="h-5 w-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-bold text-[#26342F] dark:text-[#EDF6F0]">Active Sessions</span>
                  <span className="block text-xs text-[#74817B] dark:text-[#A9BDB2]">Signed-in sessions right now</span>
                </span>
                <span className="font-display text-xl font-extrabold tabular-nums text-[#26342F] dark:text-[#EDF6F0]">
                  {hasNum(s.activeSessions) ? num(s.activeSessions).toLocaleString() : "—"}
                </span>
              </li>
            </ul>
          </Panel>
        </Reveal>

        <Reveal delay={0.06}>
          <Panel className="h-full">
            <h3 className="flex items-center gap-2 font-display text-[15px] font-bold text-[#26342F] dark:text-[#EDF6F0]">
              <Fingerprint className="h-4.5 w-4.5 text-[#087A60] dark:text-[#F2D58A]" aria-hidden="true" />
              Recent security events
            </h3>
            <p className="mb-3 mt-0.5 text-xs text-[#74817B] dark:text-[#A9BDB2]">Sign-ins and sensitive actions</p>
            {events.length === 0 ? (
              <EmptyState title="No security events" hint="Recent security activity will be listed here." />
            ) : (
              <ul className="space-y-3">
                {events.map((e, i) => (
                  <li key={str(e.id, String(i))} className="flex gap-3">
                    <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#F2D58A]/40 text-[#7A5808] dark:bg-[#E5B94F]/15 dark:text-[#F2D58A]" aria-hidden="true">
                      <AlertTriangle className="h-3.5 w-3.5" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[13px] font-semibold leading-snug text-[#26342F] dark:text-[#EDF6F0]">{str(e.description, "Security event")}</span>
                      {e.createdAt && <span className="mt-0.5 block text-xs text-[#74817B] dark:text-[#A9BDB2]">{fmtDateTime(e.createdAt)} · {timeAgo(e.createdAt)}</span>}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <Link href="/hr/security" className={`group mt-4 inline-flex items-center gap-1.5 text-[13px] font-bold text-[#087A60] hover:underline dark:text-[#F2D58A] ${focusCls} rounded-full`}>
              Open security center
              <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </Link>
          </Panel>
        </Reveal>
      </div>
    </section>
  );
}
