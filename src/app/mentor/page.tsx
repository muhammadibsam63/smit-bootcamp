"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Layers, Users, CalendarCheck, ClipboardList, ArrowRight, BookOpen, FileCheck2, GraduationCap, Sparkles, FolderKanban } from "@/components/icons";
import { Badge } from "@/components/ui/Badge";
import { CountUp } from "@/components/motion/CountUp";
import { StaggerGroup, StaggerItem, Reveal } from "@/components/motion/Reveal";

export default function MentorOverview() {
  const [batches, setBatches] = useState<any[]>([]);
  const [enrollments, setEnrollments] = useState<any[]>([]);
  const [assignments, setAssignments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      fetch("/api/batches", { credentials: "include" }).then((r) => r.json()),
      fetch("/api/enrollments", { credentials: "include" }).then((r) => r.json()),
      fetch("/api/assignments", { credentials: "include" }).then((r) => r.json()),
    ]).then(([b, e, a]) => { setBatches(b.data?.items || []); setEnrollments(e.data?.items || []); setAssignments(a.data?.items || []); }).catch(() => {}).finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="space-y-6"><div className="skeleton h-20 w-72" /><div className="grid grid-cols-2 gap-4 lg:grid-cols-4">{[1, 2, 3, 4].map((i) => <div key={i} className="skeleton h-32" />)}</div><div className="skeleton h-72" /></div>;
  const cards = [
    { label: "My batches", value: batches.length, icon: Layers, tone: "bg-[#075B49]/10 text-[#075B49] dark:text-[#7FC1EA]", href: "/mentor/batches" },
    { label: "Enrollments", value: enrollments.length, icon: Users, tone: "bg-[#16A36A]/12 text-[#08745B] dark:text-[#B9E5D5]", href: "/mentor/students" },
    { label: "Assignments", value: assignments.length, icon: ClipboardList, tone: "bg-[#F5C45E]/18 text-[#96600F] dark:text-[#F8D488]", href: "/mentor/assignments" },
    { label: "Active batches", value: batches.filter((b) => b.status === "active").length, icon: CalendarCheck, tone: "bg-[#0879D5]/14 text-[#065E9E] dark:text-[#BFE0F5]", href: "/mentor/batches" },
  ];
  const actions = [
    { href: "/mentor/attendance", label: "Mark attendance", desc: "Daily batch attendance & own check-in", icon: CalendarCheck },
    { href: "/mentor/assignments", label: "Assignments", desc: "Create and publish work", icon: ClipboardList },
    { href: "/mentor/submissions", label: "Submissions", desc: "Review and grade student work", icon: FileCheck2 },
    { href: "/mentor/students", label: "My students", desc: "Track progress and records", icon: Users },
    { href: "/mentor/projects", label: "Projects", desc: "Guide project milestones", icon: FolderKanban },
    { href: "/mentor/results", label: "Results", desc: "See quiz, exam and task scores", icon: GraduationCap },
  ];
  const studentCount = (batchId: string) => enrollments.filter((e) => String(e.batchId) === String(batchId)).length;

  return (
    <div className="space-y-6 sm:space-y-7">
      <div className="dash-hero-mentor relative overflow-hidden rounded-[1.85rem] p-5 text-white shadow-[0_30px_70px_-30px_rgba(185,122,30,0.65)] sm:p-8">
        <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-white/25 blur-3xl animate-blob" aria-hidden="true" />
        <div className="pointer-events-none absolute -bottom-20 -left-12 h-56 w-56 rounded-full bg-[#075B49]/25 blur-3xl animate-blob" style={{ animationDelay: "-6s" }} aria-hidden="true" />
        <div className="pointer-events-none absolute inset-0 bg-grid opacity-15" aria-hidden="true" />
        <div className="pointer-events-none absolute inset-0 bg-dots opacity-20" aria-hidden="true" />
        <div className="relative flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="dash-chip"><Sparkles className="h-3.5 w-3.5" /> Mentor Studio</span>
            <h2 className="mt-3 font-display text-[1.75rem] font-extrabold tracking-[-0.03em] sm:text-[2.35rem]">Teaching overview</h2>
            <p className="mt-2 max-w-xl text-sm text-white/85">Your batches, students and teaching tasks in one calm workspace.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/mentor/assignments" className="btn btn-white btn-sm group"><ClipboardList className="h-4 w-4" /> Assignments</Link>
            <Link href="/mentor/submissions" className="btn btn-outline-light btn-sm"><FileCheck2 className="h-4 w-4" /> Submissions</Link>
          </div>
        </div>
      </div>

      <StaggerGroup className="grid grid-cols-2 gap-3.5 sm:gap-4 lg:grid-cols-4" stagger={0.07}>
        {cards.map((c) => (
          <StaggerItem key={c.label} className="h-full">
            <Link href={c.href} className="card card-hover group relative flex h-full flex-col overflow-hidden p-4 sm:p-5">
              <span className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-royal via-royal/60 to-accent opacity-0 transition-opacity duration-300 group-hover:opacity-100" aria-hidden="true" />
              <span className={`flex h-10 w-10 items-center justify-center rounded-xl shadow-sm ring-1 ring-black/5 transition-transform duration-300 group-hover:scale-110 ${c.tone}`}><c.icon className="h-5 w-5" /></span>
              <p className="mt-3.5 font-display text-[1.7rem] font-extrabold leading-none tracking-tight text-primary"><CountUp value={c.value} /></p>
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
                <h3 className="font-display text-[16px] font-bold text-primary">My batches</h3>
                <p className="text-xs text-muted">Batches assigned to you.</p>
              </div>
              <Link href="/mentor/batches" className="text-sm font-semibold text-royal-dark hover:underline dark:text-royal">View all</Link>
            </div>
            {batches.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-border p-10 text-center text-sm text-muted">
                <BookOpen className="mx-auto mb-2 h-6 w-6 text-royal" />
                No batches assigned yet. HR or staff assign mentors to batches.
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {batches.slice(0, 4).map((b) => (
                  <div key={b._id} className="rounded-2xl border border-border bg-bg/40 p-4 transition hover:border-royal/35">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-3">
                        <span className="icon-tile h-10 w-10 rounded-xl"><Layers className="h-4.5 w-4.5" /></span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-primary">{b.name}</p>
                          <p className="truncate text-xs text-muted">{b.code}</p>
                        </div>
                      </div>
                      <Badge status={b.status}>{b.status}</Badge>
                    </div>
                    <div className="mt-3 flex items-center justify-between border-t border-border pt-3 text-xs text-muted">
                      <span className="inline-flex items-center gap-1.5"><Users className="h-3.5 w-3.5" /> {studentCount(b._id)} student{studentCount(b._id) === 1 ? "" : "s"}</span>
                      {b.startDate && <span>{new Date(b.startDate).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</span>}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Reveal>

        <Reveal delay={0.08}>
          <div className="card h-full p-5 sm:p-6">
            <h3 className="font-display text-[16px] font-bold text-primary">Teaching shortcuts</h3>
            <p className="text-xs text-muted">Everything you need for the next class.</p>
            <div className="mt-4 grid gap-2.5">
              {actions.map((q) => (
                <Link key={q.href} href={q.href} className="group flex items-center gap-3 rounded-2xl border border-border bg-bg/40 p-3.5 transition hover:border-royal/40 hover:bg-light-blue/50">
                  <span className="icon-tile h-10 w-10 rounded-xl transition-colors group-hover:bg-royal group-hover:text-white"><q.icon className="h-4.5 w-4.5" /></span>
                  <div className="min-w-0 flex-1"><p className="text-sm font-bold text-primary">{q.label}</p><p className="truncate text-xs text-muted">{q.desc}</p></div>
                  <ArrowRight className="h-4 w-4 shrink-0 text-muted transition-transform group-hover:translate-x-1" />
                </Link>
              ))}
            </div>
          </div>
        </Reveal>
      </div>
    </div>
  );
}
