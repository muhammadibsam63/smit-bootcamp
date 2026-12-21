"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ClipboardList, Users, CalendarCheck, ArrowRight, CheckCircle2, Clock, LifeBuoy, Sparkles, Bell } from "@/components/icons";
import { Badge } from "@/components/ui/Badge";
import { CountUp } from "@/components/motion/CountUp";
import { StaggerGroup, StaggerItem, Reveal } from "@/components/motion/Reveal";

export default function StaffOverview() {
  const [stats, setStats] = useState<any>(null);
  const [apps, setApps] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      fetch("/api/stats", { credentials: "include" }).then((r) => r.json()),
      fetch("/api/applications", { credentials: "include" }).then((r) => r.json()),
    ]).then(([s, a]) => { setStats(s.data); setApps(a.data?.items || []); }).catch(() => {}).finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="space-y-6"><div className="skeleton h-20 w-72" /><div className="grid grid-cols-2 gap-4 lg:grid-cols-4">{[1, 2, 3, 4].map((i) => <div key={i} className="skeleton h-32" />)}</div><div className="skeleton h-72" /></div>;
  const t = stats?.totals || {};
  const pending = apps.filter((a) => !["enrolled", "rejected", "accepted"].includes(a.status));
  const cards = [
    { label: "Pending applications", value: pending.length, icon: Clock, tone: "bg-[#F5C45E]/18 text-[#96600F] dark:text-[#F8D488]", href: "/staff/applications" },
    { label: "Total applications", value: t.applications ?? 0, icon: ClipboardList, tone: "bg-[#075B49]/10 text-[#075B49] dark:text-[#7FC1EA]", href: "/staff/applications" },
    { label: "Students", value: t.students ?? 0, icon: Users, tone: "bg-[#16A36A]/12 text-[#08745B] dark:text-[#B9E5D5]", href: "/staff/students" },
    { label: "Attendance rate", value: stats?.attendanceRate ?? 0, suffix: "%", icon: CalendarCheck, tone: "bg-[#0879D5]/14 text-[#065E9E] dark:text-[#BFE0F5]", href: "/staff/attendance" },
  ];
  const tasks = [
    { href: "/staff/applications", label: "Process applications", desc: `${pending.length} waiting for a status update`, icon: ClipboardList },
    { href: "/staff/attendance", label: "Mark attendance", desc: "Batch attendance & own check-in", icon: CalendarCheck },
    { href: "/staff/students", label: "Student records", desc: "View and verify student details", icon: Users },
    { href: "/staff/support", label: "Support tickets", desc: "Help learners with issues", icon: LifeBuoy },
  ];

  return (
    <div className="space-y-6 sm:space-y-7">
      <div className="dash-hero-staff relative overflow-hidden rounded-[1.85rem] p-5 text-white shadow-[0_30px_70px_-30px_rgba(16,120,84,0.65)] sm:p-8">
        <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-[#F5C45E]/30 blur-3xl animate-blob" aria-hidden="true" />
        <div className="pointer-events-none absolute -bottom-20 -left-12 h-56 w-56 rounded-full bg-white/15 blur-3xl animate-blob" style={{ animationDelay: "-6s" }} aria-hidden="true" />
        <div className="pointer-events-none absolute inset-0 bg-grid opacity-15" aria-hidden="true" />
        <div className="pointer-events-none absolute inset-0 bg-dots opacity-20" aria-hidden="true" />
        <div className="relative flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="dash-chip"><Sparkles className="h-3.5 w-3.5" /> Staff Workspace</span>
            <h2 className="mt-3 font-display text-[1.75rem] font-extrabold tracking-[-0.03em] sm:text-[2.35rem]">Operations overview</h2>
            <p className="mt-2 max-w-xl text-sm text-white/85">Process applications, mark attendance, support students and keep records accurate.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/staff/applications" className="btn btn-white btn-sm group"><ClipboardList className="h-4 w-4" /> Applications</Link>
            <Link href="/staff/students" className="btn btn-outline-light btn-sm"><Users className="h-4 w-4" /> Students</Link>
          </div>
        </div>
      </div>

      <StaggerGroup className="grid grid-cols-2 gap-3.5 sm:gap-4 lg:grid-cols-4" stagger={0.07}>
        {cards.map((c) => (
          <StaggerItem key={c.label} className="h-full">
            <Link href={c.href} className="card card-hover group relative flex h-full flex-col overflow-hidden p-4 sm:p-5">
              <span className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-royal via-royal/60 to-accent opacity-0 transition-opacity duration-300 group-hover:opacity-100" aria-hidden="true" />
              <span className={`flex h-10 w-10 items-center justify-center rounded-xl shadow-sm ring-1 ring-black/5 transition-transform duration-300 group-hover:scale-110 ${c.tone}`}><c.icon className="h-5 w-5" /></span>
              <p className="mt-3.5 font-display text-[1.7rem] font-extrabold leading-none tracking-tight text-primary"><CountUp value={c.value} suffix={c.suffix || ""} /></p>
              <p className="mt-1.5 text-xs font-medium text-muted sm:text-[13px]">{c.label}</p>
            </Link>
          </StaggerItem>
        ))}
      </StaggerGroup>

      <div className="grid gap-6 lg:grid-cols-3">
        <Reveal className="lg:col-span-2">
          <div className="card h-full p-5 sm:p-6">
            <div className="mb-4 flex items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-[16px] font-bold text-primary">Recent applications</h3>
                <p className="text-xs text-muted">Latest submissions to review.</p>
              </div>
              <Link href="/staff/applications" className="text-sm font-semibold text-royal-dark hover:underline dark:text-royal">View all</Link>
            </div>
            {apps.length === 0 ? <p className="py-10 text-center text-sm text-muted">No applications yet.</p> : (
              <div className="space-y-1">
                {apps.slice(0, 7).map((a) => (
                  <div key={a._id} className="flex items-center justify-between gap-3 rounded-xl px-2.5 py-3 transition hover:bg-light-blue/50">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-light-blue text-[11px] font-extrabold text-royal-dark dark:text-royal">{a.applicantName?.split(" ").map((w: string) => w[0]).slice(0, 2).join("").toUpperCase()}</span>
                      <div className="min-w-0"><p className="truncate text-sm font-semibold text-primary">{a.applicantName}</p><p className="truncate text-xs text-muted">{a.applicantEmail} · {a.reference}</p></div>
                    </div>
                    <Badge status={a.status}>{a.status.replace(/_/g, " ")}</Badge>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Reveal>

        <Reveal delay={0.08}>
          <div className="card h-full p-5 sm:p-6">
            <h3 className="font-display text-[16px] font-bold text-primary">Today&apos;s tasks</h3>
            <p className="text-xs text-muted">Jump straight into your workspace.</p>
            <div className="mt-4 space-y-2.5">
              {tasks.map((q) => (
                <Link key={q.href} href={q.href} className="group flex items-center gap-3 rounded-2xl border border-border bg-bg/40 p-3.5 transition hover:border-royal/40 hover:bg-light-blue/50">
                  <span className="icon-tile h-10 w-10 rounded-xl transition-colors group-hover:bg-royal group-hover:text-white"><q.icon className="h-4.5 w-4.5" /></span>
                  <div className="min-w-0 flex-1"><p className="text-sm font-bold text-primary">{q.label}</p><p className="truncate text-xs text-muted">{q.desc}</p></div>
                  <ArrowRight className="h-4 w-4 shrink-0 text-muted transition-transform group-hover:translate-x-1" />
                </Link>
              ))}
            </div>
            <div className="mt-4 flex items-start gap-2.5 rounded-2xl bg-light-blue/55 p-3.5 text-xs leading-relaxed text-muted">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" />
              <span>Changes to applications and attendance are saved on the server and recorded in the audit log.</span>
            </div>
            <Link href="/staff/announcements" className="btn btn-secondary btn-sm mt-4"><Bell className="h-3.5 w-3.5" /> Announcements</Link>
          </div>
        </Reveal>
      </div>
    </div>
  );
}
