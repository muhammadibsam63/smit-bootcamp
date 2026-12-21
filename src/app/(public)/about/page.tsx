"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { Target, Eye, Heart, ArrowRight, CheckCircle2, Sparkles, Rocket, Lightbulb, MessageSquareText, Users, BadgeCheck } from "@/components/icons";
import { Reveal, StaggerGroup, StaggerItem } from "@/components/motion/Reveal";
import { CountUp } from "@/components/motion/CountUp";

const EASE = [0.22, 1, 0.36, 1] as const;

const timeline = [
  { phase: "Discover", title: "Choose a program", desc: "Explore published bootcamps, compare duration and focus, then apply online with a simple form." },
  { phase: "Admissions", title: "Review & guidance", desc: "The admissions team reviews your application and contacts you with the next steps." },
  { phase: "Learn", title: "Daily rhythm", desc: "Join your batch, check in each day during the evening shift, and follow guided sessions with your mentor." },
  { phase: "Build", title: "Practice with feedback", desc: "Assignments, quizzes and projects turn lessons into skills. Mentors review and grade your work." },
  { phase: "Launch", title: "Graduate with proof", desc: "Earn a verifiable certificate and present your project work to employers." },
];

const values = [
  { icon: Heart, title: "Learner first", desc: "Every screen and process is designed to reduce confusion and help learners focus on growing." },
  { icon: CheckCircle2, title: "Honest by default", desc: "We show real data and real statuses. Nothing is inflated and no figure is invented." },
  { icon: Users, title: "Mentorship matters", desc: "Human guidance sits at the centre of the experience, supported by clear digital tools." },
  { icon: Lightbulb, title: "Practical learning", desc: "Concepts are tested through projects and feedback loops, not only theory." },
];

const methodology = [
  { icon: Rocket, title: "Studio-based learning", desc: "Each module ends with something built, submitted and reviewed." },
  { icon: MessageSquareText, title: "Clear feedback", desc: "Grades and feedback are shared so learners know exactly how to improve." },
  { icon: Users, title: "Cohort energy", desc: "Batches move together through the same shift, assignments and milestones." },
];

export default function About() {
  const reduce = useReducedMotion();
  const [mentors, setMentors] = useState<any[]>([]);
  const [stats, setStats] = useState<any>(null);

  useEffect(() => {
    fetch("/api/mentors").then((r) => r.json()).then((j) => setMentors(j.data?.items || [])).catch(() => {});
    fetch("/api/public/stats").then((r) => r.json()).then((j) => setStats(j.data)).catch(() => {});
  }, []);

  const statItems = stats
    ? [
        { label: "Published bootcamps", value: stats.bootcamps ?? 0 },
        { label: "Active mentors", value: stats.mentors ?? 0 },
        { label: "Active students", value: stats.students ?? 0 },
        { label: "Completed projects", value: stats.projects ?? 0 },
        { label: "Certificates issued", value: stats.certificates ?? 0 },
      ]
    : [];

  return (
    <div>
      {/* Editorial hero */}
      <section className="hero-glow relative overflow-hidden">
        <div className="pointer-events-none absolute inset-0 bg-grid opacity-50" aria-hidden="true" />
        <div className="container-page relative grid gap-12 py-16 md:py-24 lg:grid-cols-[1.05fr_0.95fr] lg:items-center">
          <div>
            <motion.p className="eyebrow" initial={reduce ? false : { opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: EASE }}>
              <Sparkles className="h-3.5 w-3.5" /> Our Story
            </motion.p>
            <motion.h1 className="mt-4 font-display text-4xl font-extrabold leading-[1.08] tracking-[-0.03em] text-primary sm:text-5xl lg:text-[3.6rem]" initial={reduce ? false : { opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, delay: 0.1, ease: EASE }}>
              Education that <span className="gradient-text">ships real skills.</span>
            </motion.h1>
            <motion.p className="mt-5 max-w-xl text-[16px] leading-relaxed text-muted" initial={reduce ? false : { opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.22, ease: EASE }}>
              SMIT BOOTCAMP is a modern learning platform built around one idea: people learn best when the path is clear, the practice is real and someone is there to guide them. We connect admissions, daily classes, attendance, assessments, projects and certificates into a single story.
            </motion.p>
            <motion.div className="mt-8 flex flex-wrap gap-3" initial={reduce ? false : { opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.32, ease: EASE }}>
              <Link href="/bootcamps" className="btn btn-primary btn-lg group">Explore Bootcamps <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" /></Link>
              <Link href="/apply" className="btn btn-secondary btn-lg">Apply Now</Link>
            </motion.div>
          </div>

          {/* Editorial visual */}
          <motion.div className="relative" initial={reduce ? false : { opacity: 0, scale: 0.96, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} transition={{ duration: 0.8, delay: 0.18, ease: EASE }}>
            <div className="absolute -inset-4 rounded-[2.25rem] bg-gradient-to-br from-[#08745B]/20 via-[#F5C45E]/10 to-transparent blur-2xl" aria-hidden="true" />
            <div className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-[#075B49] via-[#08745B] to-[#08745B] p-7 text-white shadow-[0_36px_80px_-36px_rgba(6,78,59,0.8)] sm:p-9">
              <div className="pointer-events-none absolute inset-0 bg-grid opacity-15" aria-hidden="true" />
              <div className="pointer-events-none absolute -right-10 -top-10 h-44 w-44 rounded-full bg-[#F5C45E]/30 blur-2xl animate-blob" aria-hidden="true" />
              <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-white/70">The SMIT way</p>
              <h2 className="mt-3 font-display text-2xl font-extrabold leading-tight sm:text-3xl">Learn.<br />Build.<br /><span className="text-[#F8D488]">Innovate.</span></h2>
              <div className="mt-7 space-y-3.5">
                {[
                  { k: "One connected journey", v: "Admissions → classes → projects → certificate" },
                  { k: "A steady daily rhythm", v: "Evening shift with simple check-in and check-out" },
                  { k: "Proof of work", v: "Projects and certificates that can be verified" },
                ].map((x) => (
                  <div key={x.k} className="rounded-2xl bg-white/10 px-4 py-3.5 backdrop-blur">
                    <p className="text-sm font-bold">{x.k}</p>
                    <p className="mt-0.5 text-xs text-white/75">{x.v}</p>
                  </div>
                ))}
              </div>
              <div className="mt-7 flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15"><BadgeCheck className="h-5 w-5" /></span>
                <p className="text-xs leading-relaxed text-white/80">Built for learners, mentors, staff and management — each with a portal made for their work.</p>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Mission / Vision */}
      <section className="container-page py-16 md:py-24">
        <StaggerGroup className="grid gap-5 md:grid-cols-2">
          <StaggerItem>
            <div className="card card-hover relative h-full overflow-hidden p-7 sm:p-9">
              <div className="pointer-events-none absolute -right-10 -top-10 h-36 w-36 rounded-full bg-light-blue" aria-hidden="true" />
              <span className="icon-tile relative"><Target className="h-5 w-5" /></span>
              <p className="relative mt-5 text-[11px] font-bold uppercase tracking-[0.18em] text-royal-dark dark:text-royal">Mission</p>
              <h2 className="relative mt-2 font-display text-2xl font-extrabold text-primary">Practical skills, guided with care</h2>
              <p className="relative mt-3 text-[15px] leading-relaxed text-muted">To equip learners with practical, job-ready skills through structured, project-based training and consistent mentorship — while giving educators and administrators simple tools to run everything fairly and transparently.</p>
            </div>
          </StaggerItem>
          <StaggerItem>
            <div className="card card-hover relative h-full overflow-hidden bg-gradient-to-br from-[#075B49] via-[#08745B] to-[#08745B] p-7 text-white sm:p-9">
              <div className="pointer-events-none absolute -bottom-14 -right-10 h-44 w-44 rounded-full bg-[#F5C45E]/25 blur-2xl" aria-hidden="true" />
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/15"><Eye className="h-5 w-5" /></span>
              <p className="mt-5 text-[11px] font-bold uppercase tracking-[0.18em] text-white/70">Vision</p>
              <h2 className="mt-2 font-display text-2xl font-extrabold">A trusted home for talent development</h2>
              <p className="mt-3 text-[15px] leading-relaxed text-white/80">To become a trusted platform where every learner can see their progress, every mentor can guide with clarity, and every employer can find talent with proof of real work.</p>
            </div>
          </StaggerItem>
        </StaggerGroup>
      </section>

      {/* Timeline */}
      <section className="border-y border-border/70 bg-card/50">
        <div className="container-page py-16 md:py-24">
          <Reveal className="mx-auto max-w-2xl text-center">
            <p className="eyebrow justify-center">The Journey</p>
            <h2 className="section-title mt-3">A path designed to keep you moving</h2>
            <p className="mt-3.5 text-[15px] text-muted">Each stage of the learner journey is supported by the platform, from the first form to the final certificate.</p>
          </Reveal>
          <div className="relative mx-auto mt-12 max-w-3xl">
            <motion.div className="absolute bottom-2 left-[1.15rem] top-2 w-0.5 origin-top rounded-full bg-gradient-to-b from-[#075B49] via-[#08745B] to-[#F5C45E] sm:left-1/2 sm:-translate-x-1/2" initial={reduce ? { scaleY: 1 } : { scaleY: 0 }} whileInView={{ scaleY: 1 }} viewport={{ once: true, margin: "-80px" }} transition={{ duration: 1.3, ease: EASE }} aria-hidden="true" />
            <div className="space-y-8">
              {timeline.map((t, i) => (
                <Reveal key={t.phase} delay={i * 0.05}>
                  <div className={`relative flex items-start gap-5 pl-14 sm:w-1/2 sm:pl-0 ${i % 2 === 0 ? "sm:pr-12 sm:text-right" : "sm:ml-auto sm:pl-12"}`}>
                    <span className={`absolute left-[0.55rem] top-5 flex h-5 w-5 items-center justify-center rounded-full border-[3px] border-card bg-royal shadow-sm sm:left-auto ${i % 2 === 0 ? "sm:-right-[0.6rem]" : "sm:-left-[0.6rem]"}`}>
                      <span className="h-1.5 w-1.5 rounded-full bg-white" />
                    </span>
                    <div className="card card-hover w-full p-5">
                      <p className="text-[10.5px] font-bold uppercase tracking-[0.18em] text-accent-dark dark:text-accent">{t.phase}</p>
                      <h3 className="mt-1 font-display text-[16px] font-bold text-primary">{t.title}</h3>
                      <p className="mt-1.5 text-sm leading-relaxed text-muted">{t.desc}</p>
                    </div>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Methodology + values */}
      <section className="container-page py-16 md:py-24">
        <Reveal className="mx-auto max-w-2xl text-center">
          <p className="eyebrow justify-center">Methodology &amp; Values</p>
          <h2 className="section-title mt-3">How we teach and what we stand for</h2>
        </Reveal>
        <StaggerGroup className="mt-10 grid gap-5 md:grid-cols-3">
          {methodology.map((m) => (
            <StaggerItem key={m.title}>
              <div className="card card-hover h-full p-6">
                <span className="icon-tile"><m.icon className="h-5 w-5" /></span>
                <h3 className="mt-4 font-display text-[16px] font-bold text-primary">{m.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">{m.desc}</p>
              </div>
            </StaggerItem>
          ))}
        </StaggerGroup>
        <StaggerGroup className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {values.map((v) => (
            <StaggerItem key={v.title}>
              <div className="h-full rounded-2xl border border-border bg-light-blue/40 p-5">
                <v.icon className="h-5 w-5 text-royal-dark dark:text-royal" />
                <h3 className="mt-3 text-sm font-bold text-primary">{v.title}</h3>
                <p className="mt-1.5 text-[13px] leading-relaxed text-muted">{v.desc}</p>
              </div>
            </StaggerItem>
          ))}
        </StaggerGroup>
      </section>

      {/* Team */}
      {mentors.length > 0 && (
        <section className="border-y border-border/70 bg-light-blue/40">
          <div className="container-page py-16 md:py-24">
            <Reveal className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="eyebrow">The Team</p>
                <h2 className="section-title mt-2">Mentors behind the batches</h2>
              </div>
              <Link href="/mentors" className="btn btn-secondary btn-sm group">Meet all mentors <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" /></Link>
            </Reveal>
            <StaggerGroup className="mt-9 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {mentors.slice(0, 3).map((m) => (
                <StaggerItem key={m._id}>
                  <Link href={`/mentors/${m._id}`} className="card card-hover group flex h-full items-center gap-4 p-5">
                    <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#075B49] to-[#08745B] font-display text-lg font-extrabold text-white shadow-lg shadow-[#075B49]/25">{m.name?.split(" ").map((w: string) => w[0]).slice(0, 2).join("").toUpperCase()}</span>
                    <div className="min-w-0">
                      <p className="truncate font-display font-bold text-primary transition-colors group-hover:text-royal-dark dark:group-hover:text-royal">{m.name}</p>
                      <p className="truncate text-sm text-muted">{m.profile?.designation || "Mentor"}</p>
                    </div>
                    <ArrowRight className="ml-auto h-4 w-4 shrink-0 text-muted transition-transform group-hover:translate-x-1" />
                  </Link>
                </StaggerItem>
              ))}
            </StaggerGroup>
          </div>
        </section>
      )}

      {/* Verified achievements */}
      {statItems.some((s) => s.value > 0) && (
        <section className="container-page py-16 md:py-24">
          <Reveal className="mx-auto max-w-2xl text-center">
            <p className="eyebrow justify-center"><BadgeCheck className="h-3.5 w-3.5" /> Verified Achievements</p>
            <h2 className="section-title mt-3">Numbers we can stand behind</h2>
            <p className="mt-3.5 text-[15px] text-muted">Live counts from the platform database. Updated as the community grows.</p>
          </Reveal>
          <StaggerGroup className="mt-10 grid grid-cols-2 gap-4 lg:grid-cols-5">
            {statItems.map((s) => (
              <StaggerItem key={s.label}>
                <div className="card card-hover flex h-full flex-col items-center p-6 text-center">
                  <p className="font-display text-3xl font-extrabold text-primary"><CountUp value={s.value} /></p>
                  <p className="mt-1.5 text-xs font-medium leading-snug text-muted">{s.label}</p>
                </div>
              </StaggerItem>
            ))}
          </StaggerGroup>
        </section>
      )}

      {/* CTA */}
      <section className="container-page pb-4">
        <Reveal>
          <div className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-[#075B49] via-[#08745B] to-[#08745B] px-6 py-12 text-center text-white md:px-12 md:py-14">
            <div className="pointer-events-none absolute -right-12 -top-12 h-52 w-52 rounded-full bg-[#F5C45E]/30 blur-3xl" aria-hidden="true" />
            <h2 className="relative font-display text-3xl font-extrabold tracking-tight">Be part of the next cohort</h2>
            <p className="relative mx-auto mt-3 max-w-xl text-[15px] text-white/80">Explore the bootcamps and submit your application today.</p>
            <div className="relative mt-7 flex flex-wrap justify-center gap-3">
              <Link href="/apply" className="btn btn-white btn-lg">Apply Now</Link>
              <Link href="/bootcamps" className="btn btn-outline-light btn-lg">Explore Bootcamps</Link>
            </div>
          </div>
        </Reveal>
      </section>
    </div>
  );
}
