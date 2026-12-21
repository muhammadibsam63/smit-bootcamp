"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowRight, Code, Smartphone, BarChart3, Palette, BookOpen, Sparkles, CheckCircle2,
  CalendarCheck, ClipboardList, Award, ShieldCheck, Users, FileCheck2, GraduationCap,
  Rocket, Lightbulb, MessageSquareText, MapPin, Clock, ChevronDown, Star, BadgeCheck, UserCheck, Download, QrCode,
} from "@/components/icons";
import { Reveal, StaggerGroup, StaggerItem } from "@/components/motion/Reveal";
import { CountUp } from "@/components/motion/CountUp";
import { HeroIllustration } from "@/components/home/HeroIllustration";
import { InstallApp } from "@/components/InstallApp";
import { LogoMark } from "@/components/Logo";

const EASE = [0.22, 1, 0.36, 1] as const;

const platformPillars = [
  { icon: UserCheck, title: "Admissions", desc: "Online applications with a clear review pipeline from submission to enrollment." },
  { icon: CalendarCheck, title: "Attendance", desc: "Daily check-in and check-out with a configurable shift, grace period and campus GPS check." },
  { icon: ClipboardList, title: "Academics", desc: "Assignments, submissions, quizzes, grading and results in one place." },
  { icon: Award, title: "Certificates", desc: "Issue certificates with unique IDs that anyone can verify online." },
  { icon: Rocket, title: "Projects & Career", desc: "Track projects, milestones, employers, internships and placements." },
  { icon: ShieldCheck, title: "Secure Portals", desc: "Separate HR, Staff, Mentor and Student portals with server-side access control." },
];

const journey = [
  { icon: FileCheck2, step: "01", title: "Apply online", desc: "Pick a bootcamp, share your details and get an application reference number." },
  { icon: Users, step: "02", title: "Get reviewed", desc: "The admissions team reviews your application and shares the next steps." },
  { icon: BookOpen, step: "03", title: "Learn & build", desc: "Join your batch, check in daily, complete assignments and build real projects." },
  { icon: GraduationCap, step: "04", title: "Graduate & launch", desc: "Earn a verifiable certificate and use career resources to take the next step." },
];

const methods = [
  { icon: Lightbulb, title: "Learn by doing", desc: "Every topic ends with a practical task. Concepts become skills through repetition and real problems." },
  { icon: CalendarCheck, title: "Daily rhythm", desc: "A fixed evening shift, daily attendance and guided sessions keep learners consistent." },
  { icon: MessageSquareText, title: "Feedback loops", desc: "Mentors review submissions and give clear feedback so learners improve with each cycle." },
  { icon: Rocket, title: "Portfolio first", desc: "Learners finish with projects they can show to employers and clients." },
];

const faqs = [
  { q: "How do I apply for a bootcamp?", a: "Open the Apply Now page, fill in your name, email, phone number and preferred bootcamp, then submit. You will get a reference number right away." },
  { q: "How long does the review take?", a: "The admissions team reviews applications and contacts you by email with the next steps. Timelines can differ by cohort." },
  { q: "How does daily attendance work?", a: "Students check in and check out from the portal during the daily shift (Asia/Karachi). Attendance appears on the calendar and history with times and duration." },
  { q: "What if I forget to check in or out?", a: "You can send a correction request from your attendance page. HR reviews the request and updates the record if it is approved." },
  { q: "How do I get a login account?", a: "Accounts are created by HR only. There is no public sign-up. Need access or help with your password? Contact your administrator. Once your account is ready, sign in from the Login page." },
  { q: "Can I install the portal as an app?", a: "Yes. Tap Install App in the top bar to download the Android APK or install the web app (PWA). On iPhone, use Share → Add to Home Screen." },
];

const heroHighlights = [
  { icon: UserCheck, label: "Role-based portals" },
  { icon: CalendarCheck, label: "Daily attendance" },
  { icon: BadgeCheck, label: "Verifiable certificates" },
  { icon: Smartphone, label: "Android app + PWA" },
];

const marqueeItems = [
  { icon: UserCheck, label: "Online Admissions" },
  { icon: CalendarCheck, label: "Daily Attendance" },
  { icon: ClipboardList, label: "Assignments & Quizzes" },
  { icon: Award, label: "Verifiable Certificates" },
  { icon: MessageSquareText, label: "Mentor Feedback" },
  { icon: Rocket, label: "Projects & Portfolio" },
  { icon: QrCode, label: "QR Check-in" },
  { icon: Smartphone, label: "Android App + PWA" },
  { icon: GraduationCap, label: "Career Support" },
];

const cardGradients = [
  "from-[#075443] via-[#126B50] to-[#087A60]",
  "from-[#087A60] via-[#0f9c7c] to-[#075443]",
  "from-[#075443] via-[#087A60] to-[#E5B94F]",
];

function bootcampIcon(name: string) {
  const n = (name || "").toLowerCase();
  if (n.includes("mobile") || n.includes("android") || n.includes("ios")) return Smartphone;
  if (n.includes("data") || n.includes("ai") || n.includes("science") || n.includes("machine")) return BarChart3;
  if (n.includes("design") || n.includes("graphic") || n.includes("ui")) return Palette;
  if (n.includes("web") || n.includes("full") || n.includes("stack") || n.includes("code")) return Code;
  return BookOpen;
}

export default function Home() {
  const reduce = useReducedMotion();
  const [bootcamps, setBootcamps] = useState<any[]>([]);
  const [bootcampsLoading, setBootcampsLoading] = useState(true);
  const [mentors, setMentors] = useState<any[]>([]);
  const [projects, setProjects] = useState<any[]>([]);
  const [events, setEvents] = useState<any[]>([]);
  const [sponsors, setSponsors] = useState<any[]>([]);
  const [stats, setStats] = useState<any>(null);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  useEffect(() => {
    const get = (url: string) => fetch(url).then((r) => r.json()).then((j) => j.data).catch(() => null);
    get("/api/bootcamps?status=published").then((d) => setBootcamps(d?.items || [])).finally(() => setBootcampsLoading(false));
    get("/api/mentors").then((d) => setMentors(d?.items || []));
    get("/api/public/projects").then((d) => setProjects(d?.items || []));
    get("/api/public/events").then((d) => setEvents(d?.items || []));
    get("/api/public/sponsors").then((d) => setSponsors(d?.items || []));
    get("/api/public/stats").then((d) => setStats(d));
  }, []);

  const statItems = stats
    ? [
        { label: "Published bootcamps", value: stats.bootcamps ?? 0, icon: BookOpen },
        { label: "Active mentors", value: stats.mentors ?? 0, icon: Users },
        { label: "Active students", value: stats.students ?? 0, icon: GraduationCap },
        { label: "Completed projects", value: stats.projects ?? 0, icon: Rocket },
        { label: "Certificates issued", value: stats.certificates ?? 0, icon: BadgeCheck },
      ]
    : [];

  return (
    <>
      {/* ---------- HERO ---------- */}
      <section className="relative px-3 pt-3 sm:px-5 sm:pt-4">
        <div className="panel-brand relative mx-auto max-w-[1240px] overflow-hidden rounded-[2rem] text-white shadow-[0_60px_130px_-50px_rgba(7,84,67,0.85)] sm:rounded-[2.75rem]">
          <div className="pointer-events-none absolute inset-0 bg-grid opacity-20" aria-hidden="true" />
          <div className="pointer-events-none absolute -left-24 -top-24 h-[26rem] w-[26rem] rounded-full bg-[#DDEFE7]/25 blur-3xl animate-blob" aria-hidden="true" />
          <div className="pointer-events-none absolute -right-16 top-10 h-[24rem] w-[24rem] rounded-full bg-[#E5B94F]/25 blur-3xl animate-blob" style={{ animationDelay: "-6s" }} aria-hidden="true" />
          <div className="pointer-events-none absolute -bottom-28 left-1/3 h-80 w-80 rounded-full bg-[#087A60]/60 blur-3xl animate-blob" style={{ animationDelay: "-10s" }} aria-hidden="true" />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-[#043127]/45 to-transparent" aria-hidden="true" />

          <div className="container-page relative grid items-center gap-14 pb-12 pt-12 md:pb-16 md:pt-16 lg:grid-cols-[1.02fr_0.98fr] lg:gap-10 lg:pb-20 lg:pt-20">
            <div>
              <motion.span
                className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-white/90 backdrop-blur"
                initial={reduce ? false : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, ease: EASE }}
              >
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#E5B94F] opacity-70" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-[#E5B94F]" />
                </span>
                Admissions open — apply for the next cohort
              </motion.span>

              <h1 className="mt-6 font-display text-[2.9rem] font-extrabold leading-[1.02] tracking-[-0.035em] text-white sm:text-[4rem] lg:text-[4.6rem]">
                {["Learn.", "Build."].map((w, i) => (
                  <motion.span
                    key={w}
                    className="mr-3 inline-block"
                    initial={reduce ? false : { opacity: 0, y: 28 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.65, delay: 0.08 + i * 0.1, ease: EASE }}
                  >
                    {w}
                  </motion.span>
                ))}
                <br />
                <motion.span
                  className="relative inline-block pb-2"
                  initial={reduce ? false : { opacity: 0, y: 28 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.7, delay: 0.3, ease: EASE }}
                >
                  <span className="text-gold-gradient">Innovate.</span>
                  <svg className="absolute -bottom-1 left-0 h-3 w-full text-[#E5B94F]" viewBox="0 0 220 12" fill="none" preserveAspectRatio="none" aria-hidden="true">
                    <path d="M3 9C50 3 150 2 217 7" stroke="currentColor" strokeWidth="5" strokeLinecap="round" opacity="0.85" />
                  </svg>
                </motion.span>
              </h1>

              <motion.p
                className="mt-6 max-w-xl text-[15.5px] leading-relaxed text-white/78 sm:text-[1.05rem]"
                initial={reduce ? false : { opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, delay: 0.4, ease: EASE }}
              >
                SMIT BOOTCAMP brings the whole learning journey into one warm, connected platform. Discover a program, apply online, attend daily classes, submit assignments, build projects and earn verifiable certificates.
              </motion.p>

              <motion.div
                className="mt-8 flex flex-wrap items-center gap-3"
                initial={reduce ? false : { opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, delay: 0.5, ease: EASE }}
              >
                <Link href="/apply" className="btn btn-accent btn-lg group shine-sweep">
                  Apply Now <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                </Link>
                <Link href="/bootcamps" className="btn btn-outline-light btn-lg">
                  Explore Bootcamps
                </Link>
                <Link href="/login" className="inline-flex items-center gap-1.5 text-sm font-semibold text-white/85 underline-offset-4 hover:text-[#F2D58A] hover:underline">
                  Portal Login <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </motion.div>

              <motion.ul
                className="mt-8 flex flex-wrap gap-2.5"
                initial={reduce ? false : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, delay: 0.62, ease: EASE }}
              >
                {heroHighlights.map((h) => (
                  <li
                    key={h.label}
                    className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white/90 backdrop-blur transition hover:-translate-y-0.5 hover:border-[#E5B94F]/50 hover:bg-white/15"
                  >
                    <h.icon className="h-3.5 w-3.5 text-[#E5B94F]" /> {h.label}
                  </li>
                ))}
              </motion.ul>
            </div>

            <motion.div
              initial={reduce ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.7, delay: 0.2 }}
            >
              <HeroIllustration />
            </motion.div>
          </div>

          {/* Real stats strip (from live database) */}
          {statItems.some((s) => s.value > 0) && (
            <motion.div
              className="relative border-t border-white/12 bg-[#043127]/35 backdrop-blur"
              initial={reduce ? false : { opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.75, ease: EASE }}
            >
              <div className="container-page grid grid-cols-2 gap-x-4 gap-y-5 py-7 sm:grid-cols-3 lg:grid-cols-5">
                {statItems.map((s) => (
                  <div key={s.label} className="flex items-center gap-3">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/10 text-[#E5B94F] ring-1 ring-white/15">
                      <s.icon className="h-5 w-5" />
                    </span>
                    <div>
                      <p className="font-display text-2xl font-extrabold leading-none tracking-tight text-white">
                        <CountUp value={s.value} />
                      </p>
                      <p className="mt-1 text-[11.5px] font-medium leading-snug text-white/65">{s.label}</p>
                    </div>
                  </div>
                ))}
              </div>
            </motion.div>
          )}
        </div>
      </section>

      {/* ---------- FEATURE MARQUEE ---------- */}
      <section className="py-8 md:py-10" aria-label="Platform highlights">
        <div className="marquee-mask overflow-hidden">
          <div className={`flex w-max gap-3 ${reduce ? "" : "animate-marquee"}`}>
            {[0, 1].map((copy) => (
              <div key={copy} className="flex shrink-0 gap-3" aria-hidden={copy === 1}>
                {marqueeItems.map((m) => (
                  <span
                    key={`${copy}-${m.label}`}
                    className="inline-flex items-center gap-2.5 rounded-full border border-border bg-white px-4 py-2.5 text-[13px] font-semibold text-primary shadow-sm"
                  >
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-light-blue text-royal-dark">
                      <m.icon className="h-3.5 w-3.5" />
                    </span>
                    {m.label}
                  </span>
                ))}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ---------- PLATFORM PILLARS ---------- */}
      <section className="container-page py-12 md:py-20">
        <Reveal className="mx-auto max-w-2xl text-center">
          <p className="eyebrow-pill justify-center"><Sparkles className="h-3.5 w-3.5" /> The Platform</p>
          <h2 className="section-title mt-4">Everything a bootcamp needs, in one calm place</h2>
          <p className="mt-3.5 text-[15px] leading-relaxed text-muted">
            From the first application to the final certificate — each module is connected so students, mentors, staff and management always see the same real data.
          </p>
        </Reveal>
        <StaggerGroup className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {platformPillars.map((f, i) => {
            const featured = i === 0;
            return (
              <StaggerItem key={f.title} className="h-full">
                <div
                  className={`group relative h-full overflow-hidden rounded-[1.5rem] p-6 transition-all duration-300 ${
                    featured
                      ? "panel-brand border border-[#075443] text-white shadow-[0_28px_60px_-30px_rgba(7,84,67,0.85)] hover:-translate-y-1.5"
                      : "card card-hover"
                  }`}
                >
                  {featured && <div className="pointer-events-none absolute inset-0 bg-grid opacity-15" aria-hidden="true" />}
                  <span
                    className={`pointer-events-none absolute right-5 top-4 font-display text-[2.6rem] font-extrabold leading-none transition-colors duration-300 ${
                      featured ? "text-white/10" : "text-primary/[0.05] group-hover:text-royal/10"
                    }`}
                    aria-hidden="true"
                  >
                    0{i + 1}
                  </span>
                  <span
                    className={`inline-flex h-12 w-12 items-center justify-center rounded-2xl shadow-sm transition-all duration-300 group-hover:scale-105 ${
                      featured
                        ? "bg-[#E5B94F] text-[#075443] shadow-[0_10px_24px_-10px_rgba(245,196,94,0.8)]"
                        : "bg-gradient-to-br from-light-blue to-white text-royal-dark ring-1 ring-royal/10 group-hover:from-royal group-hover:to-royal-dark group-hover:text-white group-hover:shadow-lg group-hover:shadow-royal/25"
                    }`}
                  >
                    <f.icon className="h-5 w-5" />
                  </span>
                  <h3 className={`mt-5 font-display text-[17px] font-bold ${featured ? "text-white" : "text-primary"}`}>{f.title}</h3>
                  <p className={`mt-2 text-sm leading-relaxed ${featured ? "text-white/75" : "text-muted"}`}>{f.desc}</p>
                  {featured && (
                    <span className="mt-4 inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.12em] text-[#E5B94F]">
                      Start here <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
                    </span>
                  )}
                  {!featured && (
                    <span className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-royal via-royal/60 to-accent opacity-0 transition-opacity duration-300 group-hover:opacity-100" aria-hidden="true" />
                  )}
                </div>
              </StaggerItem>
            );
          })}
        </StaggerGroup>
      </section>

      {/* ---------- FEATURED BOOTCAMPS ---------- */}
      <section className="relative overflow-hidden border-y border-border/70 bg-white/70">
        <div className="pointer-events-none absolute inset-0 bg-soft-gradient opacity-80" aria-hidden="true" />
        <div className="pointer-events-none absolute inset-0 bg-dots opacity-40" aria-hidden="true" />
        <div className="container-page relative py-16 md:py-24">
          <Reveal className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="eyebrow-pill">Programs</p>
              <h2 className="section-title mt-4">Find your bootcamp</h2>
              <p className="mt-3 max-w-xl text-[15px] text-muted">Choose a program and apply online. Program details are confirmed by the admissions team.</p>
            </div>
            <Link href="/bootcamps" className="btn btn-secondary btn-sm group">
              View all bootcamps <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </Link>
          </Reveal>

          {bootcampsLoading ? (
            <div className="mt-10 grid gap-5 md:grid-cols-3">{[1, 2, 3].map((i) => <div key={i} className="skeleton h-80" />)}</div>
          ) : bootcamps.length === 0 ? (
            <Reveal className="card mt-10 p-10 text-center">
              <span className="icon-tile mx-auto"><BookOpen className="h-5 w-5" /></span>
              <p className="mt-4 font-bold text-primary">Bootcamps will be listed here soon.</p>
              <p className="mt-1.5 text-sm text-muted">You can still submit an application and our team will guide you to the right program.</p>
              <Link href="/apply" className="btn btn-primary mt-5">Apply Now</Link>
            </Reveal>
          ) : (
            <StaggerGroup className="mt-10 grid gap-5 md:grid-cols-3">
              {bootcamps.slice(0, 3).map((b, i) => {
                const Icon = bootcampIcon(b.name);
                return (
                  <StaggerItem key={b._id} className="h-full">
                    <div className="card card-hover group flex h-full flex-col overflow-hidden">
                      <div className={`relative h-40 overflow-hidden bg-gradient-to-br ${cardGradients[i % cardGradients.length]} p-5 text-white`}>
                        <div className="absolute inset-0 bg-grid opacity-25" aria-hidden="true" />
                        <div className="absolute -right-8 -top-10 h-36 w-36 rounded-full bg-white/10" aria-hidden="true" />
                        <div className="absolute -bottom-14 -left-8 h-32 w-32 rounded-full bg-white/10" aria-hidden="true" />
                        <svg className="absolute right-5 top-4 h-16 w-16 text-white/25" viewBox="0 0 100 100" fill="none" aria-hidden="true">
                          <circle cx="50" cy="50" r="44" stroke="currentColor" strokeWidth="2" strokeDasharray="5 7" />
                        </svg>
                        <Icon className="absolute -bottom-3 right-3 h-24 w-24 text-white/10 transition-transform duration-500 group-hover:scale-110 group-hover:rotate-3" aria-hidden="true" />
                        <div className="relative flex h-full flex-col justify-between">
                          <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.14em] backdrop-blur">
                            <Sparkles className="h-3 w-3 text-[#E5B94F]" /> Bootcamp
                          </span>
                          <div className="flex items-center gap-3">
                            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/20 shadow-inner backdrop-blur transition-transform duration-300 group-hover:scale-110">
                              <Icon className="h-5 w-5" />
                            </span>
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-semibold backdrop-blur">
                              <Clock className="h-3.5 w-3.5" /> {b.durationWeeks ? `${b.durationWeeks} weeks` : "Flexible duration"}
                            </span>
                          </div>
                        </div>
                      </div>
                      <div className="flex flex-1 flex-col p-6">
                        <h3 className="font-display text-lg font-extrabold leading-snug text-primary transition-colors group-hover:text-royal-dark">{b.name}</h3>
                        <p className="mt-2 line-clamp-3 flex-1 text-sm leading-relaxed text-muted">{b.description || "Program details are shared during admissions."}</p>
                        <div className="mt-5 flex items-center gap-2 border-t border-border pt-4">
                          <Link href={`/apply?bootcamp=${b._id}`} className="btn btn-primary btn-sm flex-1">Apply Now</Link>
                          <Link href={`/bootcamps/${b._id}`} className="btn btn-secondary btn-sm flex-1">View Details</Link>
                        </div>
                      </div>
                    </div>
                  </StaggerItem>
                );
              })}
            </StaggerGroup>
          )}
        </div>
      </section>

      {/* ---------- APP (APK + PWA) ---------- */}
      <section className="container-page py-16 md:py-24">
        <Reveal>
          <div className="relative overflow-hidden rounded-[2.25rem] border border-border bg-white px-6 py-10 shadow-[0_36px_80px_-48px_rgba(7,84,67,0.55)] md:px-12 md:py-14">
            <div className="pointer-events-none absolute inset-0 bg-soft-gradient opacity-90" aria-hidden="true" />
            <div className="pointer-events-none absolute -left-20 -top-20 h-72 w-72 rounded-full bg-[#DDEFE7]/45 blur-3xl animate-blob" aria-hidden="true" />
            <div className="pointer-events-none absolute -bottom-24 right-1/4 h-72 w-72 rounded-full bg-[#E5B94F]/20 blur-3xl animate-blob" style={{ animationDelay: "-6s" }} aria-hidden="true" />

            <div className="relative grid items-center gap-12 md:grid-cols-[1.1fr_0.9fr]">
              <div>
                <span className="eyebrow-pill"><Smartphone className="h-3.5 w-3.5" /> SMIT BOOTCAMP App</span>
                <h2 className="section-title mt-5">
                  Take your bootcamp <span className="gradient-text">with you.</span>
                </h2>
                <p className="mt-4 max-w-lg text-[15px] leading-relaxed text-muted">
                  Use the same portal on your phone in a full-screen app. Download the Android app, or install the web app (PWA) without any download.
                </p>

                <div className="mt-7 flex flex-wrap gap-3">
                  <a href="/downloads/smit-bootcamp-android.apk" download className="btn btn-primary btn-lg group">
                    <Download className="h-4 w-4 transition-transform group-hover:-translate-y-0.5" /> Download Android App (.APK)
                  </a>
                  <InstallApp variant="cta" />
                </div>
                <p className="mt-3 text-xs text-muted">APK: Android 7.0+ · 1.5 MB · PWA: works on iPhone and desktop, no download needed.</p>

                <ul className="mt-7 grid gap-3 text-sm text-primary sm:grid-cols-2">
                  {[
                    "Same account and data as the website",
                    "Full-screen, app-like experience",
                    "Signed APK, verified app link",
                    "PWA installs in one tap",
                  ].map((t) => (
                    <li key={t} className="flex items-center gap-2.5">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-royal" /> {t}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="relative mx-auto w-full max-w-[270px]">
                <div className="absolute -inset-6 rounded-[3rem] bg-[#DDEFE7]/50 blur-3xl" aria-hidden="true" />
                <motion.div
                  className="relative rounded-[2.4rem] border border-white/60 bg-gradient-to-b from-[#087A60] to-[#075443] p-2.5 shadow-[0_36px_70px_-24px_rgba(7,84,67,0.75)]"
                  {...(reduce ? {} : { animate: { y: [0, -10, 0] }, transition: { duration: 6, repeat: Infinity, ease: "easeInOut" as const } })}
                >
                  <div className="rounded-[1.9rem] bg-gradient-to-b from-[#F7F7F2] to-[#EDF6F0] p-4 text-primary">
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-2">
                        <LogoMark className="h-8 w-8" />
                        <span className="text-[11px] font-extrabold tracking-tight">SMIT BOOTCAMP</span>
                      </span>
                      <span className="h-2 w-2 rounded-full bg-success" />
                    </div>
                    <div className="mt-4 rounded-2xl bg-gradient-to-br from-[#087A60] to-[#075443] p-4 text-white shadow-lg shadow-[#075443]/25">
                      <p className="text-[9px] font-semibold uppercase tracking-[0.16em] text-white/70">Today&apos;s Shift</p>
                      <p className="mt-1 font-display text-lg font-extrabold">5:00 PM – 11:00 PM</p>
                      <p className="mt-0.5 text-[10px] text-white/75">Daily check-in &amp; check-out</p>
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-2.5">
                      <div className="rounded-xl border border-border bg-white p-3">
                        <ClipboardList className="h-4 w-4 text-royal" />
                        <p className="mt-1.5 text-[11px] font-bold">Assignments</p>
                        <p className="text-[9.5px] text-muted">Submit &amp; track</p>
                      </div>
                      <div className="rounded-xl border border-border bg-white p-3">
                        <Award className="h-4 w-4 text-[#B88A2F]" />
                        <p className="mt-1.5 text-[11px] font-bold">Certificate</p>
                        <p className="text-[9.5px] text-muted">Verify online</p>
                      </div>
                      <div className="col-span-2 rounded-xl border border-border bg-white p-3">
                        <div className="flex items-center justify-between">
                          <p className="text-[10px] font-bold">Build progress</p>
                          <span className="text-[10px] font-bold text-success">72%</span>
                        </div>
                        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-light-blue">
                          <div className="h-full w-[72%] rounded-full bg-gradient-to-r from-royal-dark via-royal to-accent" />
                        </div>
                      </div>
                    </div>
                    <p className="mt-3 text-center text-[9px] font-semibold uppercase tracking-[0.18em] text-muted">Learn · Build · Innovate</p>
                    <p className="mt-1 text-center text-[9px] font-medium text-muted/70">Sample dashboard — illustrative only</p>
                  </div>
                </motion.div>
              </div>
            </div>
          </div>
        </Reveal>
      </section>

      {/* ---------- LEARNING JOURNEY ---------- */}
      <section className="container-page pb-16 md:pb-24">
        <Reveal className="mx-auto max-w-2xl text-center">
          <p className="eyebrow-pill justify-center">Learning Journey</p>
          <h2 className="section-title mt-4">From application to graduation</h2>
          <p className="mt-3.5 text-[15px] text-muted">Four clear steps. No confusion about what comes next.</p>
        </Reveal>
        <div className="relative mt-14">
          <div className="pointer-events-none absolute left-0 right-0 top-[4.9rem] hidden h-px bg-gradient-to-r from-transparent via-royal/35 to-transparent lg:block" aria-hidden="true" />
          <StaggerGroup className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4" stagger={0.12}>
            {journey.map((s) => (
              <StaggerItem key={s.step} className="h-full">
                <div className="card card-hover group relative h-full p-6 pt-9 text-center">
                  <span className="absolute left-1/2 top-0 -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#E5B94F]/50 bg-[#F2D58A] px-3.5 py-1 text-[10.5px] font-extrabold tracking-[0.18em] text-[#7A5A1A] shadow-sm">
                    STEP {s.step}
                  </span>
                  <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-[#087A60] to-[#075443] text-white shadow-lg shadow-[#087A60]/25 ring-4 ring-white transition-transform duration-300 group-hover:-rotate-3 group-hover:scale-105">
                    <s.icon className="h-6 w-6" />
                  </span>
                  <h3 className="mt-4 font-display text-[16.5px] font-bold text-primary">{s.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted">{s.desc}</p>
                </div>
              </StaggerItem>
            ))}
          </StaggerGroup>
        </div>
      </section>

      {/* ---------- TEACHING METHODOLOGY ---------- */}
      <section className="relative overflow-hidden border-y border-border/70 bg-light-blue/50">
        <div className="pointer-events-none absolute -right-20 top-10 h-72 w-72 rounded-full bg-[#E5B94F]/20 blur-3xl" aria-hidden="true" />
        <div className="pointer-events-none absolute -left-24 bottom-0 h-72 w-72 rounded-full bg-royal/10 blur-3xl" aria-hidden="true" />
        <div className="container-page relative grid gap-12 py-16 md:py-24 lg:grid-cols-[0.9fr_1.1fr] lg:items-center">
          <Reveal>
            <p className="eyebrow-pill">Teaching Methodology</p>
            <h2 className="section-title mt-4">Structured learning that feels human</h2>
            <p className="mt-4 text-[15px] leading-relaxed text-muted">
              Good teaching is more than content. We combine a steady rhythm, practical work and feedback from mentors so every learner moves forward with confidence.
            </p>
            <div className="mt-7 rounded-2xl border border-border bg-white p-5 shadow-sm">
              <div className="flex items-center gap-3">
                <span className="icon-tile"><Clock className="h-5 w-5" /></span>
                <div>
                  <p className="text-sm font-bold text-primary">One clear daily shift</p>
                  <p className="text-xs text-muted">Evening sessions in Asia/Karachi time. Set by HR in the attendance policy.</p>
                </div>
              </div>
              <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-light-blue">
                <motion.div
                  className="h-full rounded-full bg-gradient-to-r from-[#075443] via-[#087A60] to-[#E5B94F]"
                  initial={reduce ? { width: "100%" } : { width: 0 }}
                  whileInView={{ width: "100%" }}
                  viewport={{ once: true }}
                  transition={{ duration: 1.2, ease: EASE }}
                />
              </div>
            </div>
            <Link href="/about" className="btn btn-secondary mt-7 group">
              Our approach <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </Link>
          </Reveal>
          <StaggerGroup className="grid gap-4 sm:grid-cols-2">
            {methods.map((m) => (
              <StaggerItem key={m.title} className="h-full">
                <div className="card card-hover h-full p-6">
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-light-blue to-white text-royal-dark shadow-sm ring-1 ring-royal/10">
                    <m.icon className="h-5 w-5" />
                  </span>
                  <h3 className="mt-4 font-display text-[15.5px] font-bold text-primary">{m.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted">{m.desc}</p>
                </div>
              </StaggerItem>
            ))}
          </StaggerGroup>
        </div>
      </section>

      {/* ---------- MENTORS ---------- */}
      {mentors.length > 0 && (
        <section className="container-page py-16 md:py-24">
          <Reveal className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="eyebrow-pill">Mentors</p>
              <h2 className="section-title mt-4">Learn from people who build</h2>
              <p className="mt-3 max-w-xl text-[15px] text-muted">Mentors guide batches, review work and share practical experience.</p>
            </div>
            <Link href="/mentors" className="btn btn-secondary btn-sm group">
              All mentors <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </Link>
          </Reveal>
          <StaggerGroup className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {mentors.slice(0, 3).map((m) => (
              <StaggerItem key={m._id} className="h-full">
                <Link href={`/mentors/${m._id}`} className="card card-hover group flex h-full flex-col p-6">
                  <div className="flex items-center gap-4">
                    {m.profile?.avatarUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={m.profile.avatarUrl} alt="" className="h-14 w-14 rounded-2xl object-cover ring-2 ring-light-blue" />
                    ) : (
                      <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-[#087A60] to-[#075443] font-display text-lg font-extrabold text-white shadow-lg shadow-[#087A60]/25">
                        {m.name?.split(" ").map((w: string) => w[0]).slice(0, 2).join("").toUpperCase()}
                      </span>
                    )}
                    <div className="min-w-0">
                      <h3 className="truncate font-display text-[16px] font-bold text-primary transition-colors group-hover:text-royal-dark">{m.name}</h3>
                      <p className="truncate text-sm text-muted">{m.profile?.designation || "Mentor"}</p>
                    </div>
                  </div>
                  {m.profile?.bio && <p className="mt-4 line-clamp-3 flex-1 text-sm leading-relaxed text-muted">{m.profile.bio}</p>}
                  <div className="mt-4 flex flex-wrap gap-1.5">
                    {(m.bootcamps?.length ? m.bootcamps.slice(0, 2) : [m.profile?.department || "Mentorship"]).map((tag: string) => (
                      <span key={tag} className="chip">{tag}</span>
                    ))}
                  </div>
                </Link>
              </StaggerItem>
            ))}
          </StaggerGroup>
        </section>
      )}

      {/* ---------- STUDENT PROJECTS ---------- */}
      {projects.length > 0 && (
        <section className="border-y border-border/70 bg-white/70">
          <div className="container-page py-16 md:py-24">
            <Reveal className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="eyebrow-pill">Student Work</p>
                <h2 className="section-title mt-4">Projects built by learners</h2>
                <p className="mt-3 max-w-xl text-[15px] text-muted">Completed projects from the platform. Real work, real feedback.</p>
              </div>
              <Link href="/projects" className="btn btn-secondary btn-sm group">
                All projects <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </Link>
            </Reveal>
            <StaggerGroup className="mt-10 grid gap-5 md:grid-cols-3">
              {projects.slice(0, 3).map((p) => (
                <StaggerItem key={p._id} className="h-full">
                  <div className="card card-hover group flex h-full flex-col p-6">
                    <div className="flex items-start justify-between gap-3">
                      <span className="icon-tile"><Rocket className="h-5 w-5" /></span>
                      {typeof p.score === "number" && (
                        <span className="rounded-full bg-[#087A60]/10 px-3 py-1 text-xs font-bold text-success">Score {p.score}</span>
                      )}
                    </div>
                    <h3 className="mt-4 font-display text-[16px] font-bold text-primary transition-colors group-hover:text-royal-dark">{p.title}</h3>
                    <p className="mt-2 line-clamp-3 flex-1 text-sm leading-relaxed text-muted">{p.description || "Project details are shared by the student."}</p>
                    <p className="mt-4 border-t border-border pt-4 text-xs font-semibold text-muted">
                      Built by <span className="text-primary">{p.studentId?.name || "SMIT BOOTCAMP student"}</span>
                    </p>
                  </div>
                </StaggerItem>
              ))}
            </StaggerGroup>
          </div>
        </section>
      )}

      {/* ---------- VERIFIED ACHIEVEMENTS (real database counts) ---------- */}
      {statItems.some((s) => s.value > 0) && (
        <section className="container-page py-16 md:py-24">
          <Reveal>
            <div className="panel-brand relative overflow-hidden rounded-[2.25rem] px-6 py-12 text-white shadow-[0_44px_90px_-44px_rgba(7,84,67,0.85)] md:px-12 md:py-14">
              <div className="pointer-events-none absolute inset-0 bg-grid opacity-15" aria-hidden="true" />
              <div className="pointer-events-none absolute -right-20 -top-20 h-72 w-72 rounded-full bg-[#E5B94F]/25 blur-3xl animate-blob" aria-hidden="true" />
              <div className="pointer-events-none absolute -bottom-24 -left-16 h-72 w-72 rounded-full bg-[#DDEFE7]/25 blur-3xl animate-blob" style={{ animationDelay: "-6s" }} aria-hidden="true" />

              <div className="relative mx-auto max-w-2xl text-center">
                <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-white/90 backdrop-blur">
                  <BadgeCheck className="h-3.5 w-3.5 text-[#E5B94F]" /> Verified Achievements
                </span>
                <h2 className="mt-4 font-display text-3xl font-extrabold leading-tight tracking-[-0.03em] text-white md:text-[2.5rem]">Real numbers from the platform</h2>
                <p className="mt-3 text-[15px] leading-relaxed text-white/70">These counts come directly from the live database. Nothing is inflated.</p>
              </div>

              <StaggerGroup className="relative mt-10 grid grid-cols-2 gap-4 lg:grid-cols-5">
                {statItems.map((s) => (
                  <StaggerItem key={s.label} className="h-full">
                    <div className="flex h-full flex-col items-center rounded-2xl border border-white/15 bg-white/10 p-6 text-center backdrop-blur transition hover:-translate-y-1 hover:bg-white/15">
                      <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#E5B94F]/20 text-[#E5B94F] ring-1 ring-[#E5B94F]/30">
                        <s.icon className="h-5 w-5" />
                      </span>
                      <p className="mt-4 font-display text-3xl font-extrabold tracking-tight text-[#F2D58A]">
                        <CountUp value={s.value} />
                      </p>
                      <p className="mt-1 text-xs font-medium leading-snug text-white/70">{s.label}</p>
                    </div>
                  </StaggerItem>
                ))}
              </StaggerGroup>
              <div className="relative mt-8 text-center">
                <Link href="/verify" className="btn btn-accent btn-sm">
                  <ShieldCheck className="h-4 w-4" /> Verify a certificate
                </Link>
              </div>
            </div>
          </Reveal>
        </section>
      )}

      {/* ---------- SPONSORS (only when real records exist) ---------- */}
      {sponsors.length > 0 && (
        <section className="border-y border-border/70 bg-light-blue/40">
          <div className="container-page py-14 md:py-20">
            <Reveal className="text-center">
              <p className="eyebrow-pill justify-center">Partners</p>
              <h2 className="section-title mt-4">Sponsors &amp; supporters</h2>
            </Reveal>
            <StaggerGroup className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {sponsors.slice(0, 6).map((sp) => (
                <StaggerItem key={sp._id} className="h-full">
                  <div className="card card-hover flex h-full items-center gap-4 p-5">
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#087A60] to-[#075443] font-display text-base font-extrabold text-white">
                      {sp.name?.slice(0, 2).toUpperCase()}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-bold text-primary">{sp.name}</p>
                      {sp.tier && <p className="text-xs text-muted">{sp.tier} partner</p>}
                    </div>
                    <Star className="ml-auto h-4 w-4 shrink-0 text-accent" />
                  </div>
                </StaggerItem>
              ))}
            </StaggerGroup>
            <Reveal className="mt-7 text-center">
              <Link href="/sponsors" className="text-sm font-semibold text-royal-dark hover:underline">See all sponsors</Link>
            </Reveal>
          </div>
        </section>
      )}

      {/* ---------- EVENTS ---------- */}
      {events.length > 0 && (
        <section className="container-page py-16 md:py-24">
          <Reveal className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="eyebrow-pill">Events</p>
              <h2 className="section-title mt-4">Upcoming on campus</h2>
            </div>
            <Link href="/events" className="btn btn-secondary btn-sm group">
              All events <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </Link>
          </Reveal>
          <StaggerGroup className="mt-10 grid gap-5 md:grid-cols-2">
            {events.slice(0, 2).map((ev) => {
              const date = new Date(ev.startsAt);
              return (
                <StaggerItem key={ev._id} className="h-full">
                  <div className="card card-hover flex h-full items-start gap-5 p-6">
                    <div className="flex h-16 w-16 shrink-0 flex-col items-center justify-center rounded-2xl bg-gradient-to-br from-[#087A60] to-[#075443] text-white shadow-lg shadow-[#087A60]/25">
                      <span className="font-display text-xl font-extrabold leading-none">{date.getDate()}</span>
                      <span className="mt-0.5 text-[10px] font-semibold uppercase tracking-wider text-white/80">
                        {date.toLocaleString("en", { month: "short" })}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-display text-[16.5px] font-bold text-primary">{ev.title}</h3>
                      <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-muted">{ev.description}</p>
                      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
                        <span className="flex items-center gap-1.5"><Clock className="h-3.5 w-3.5 text-royal" /> {date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
                        {ev.location && <span className="flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5 text-royal" /> {ev.location}</span>}
                      </div>
                    </div>
                  </div>
                </StaggerItem>
              );
            })}
          </StaggerGroup>
        </section>
      )}

      {/* ---------- FAQ ---------- */}
      <section className="border-t border-border/70 bg-white/70">
        <div className="container-page grid gap-10 py-16 md:py-24 lg:grid-cols-[0.8fr_1.2fr]">
          <Reveal>
            <p className="eyebrow-pill">FAQ</p>
            <h2 className="section-title mt-4">Questions? Start here.</h2>
            <p className="mt-4 text-[15px] leading-relaxed text-muted">Short answers to the things people ask most. Need something else? We are one message away.</p>
            <Link href="/contact" className="btn btn-secondary mt-6">
              <MessageSquareText className="h-4 w-4" /> Contact us
            </Link>
          </Reveal>
          <Reveal delay={0.1}>
            <div className="space-y-3">
              {faqs.map((f, i) => {
                const isOpen = openFaq === i;
                return (
                  <div
                    key={f.q}
                    className={`overflow-hidden rounded-2xl border bg-white transition-all ${
                      isOpen ? "border-royal/35 shadow-[0_18px_44px_-28px_rgba(7,84,67,0.55)]" : "border-border hover:border-royal/25"
                    }`}
                  >
                    <button
                      className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left"
                      onClick={() => setOpenFaq(isOpen ? null : i)}
                      aria-expanded={isOpen}
                      aria-controls={`faq-panel-${i}`}
                    >
                      <span className="text-[15px] font-semibold text-primary">{f.q}</span>
                      <motion.span
                        animate={{ rotate: isOpen ? 180 : 0 }}
                        transition={{ duration: 0.22 }}
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition-colors ${
                          isOpen ? "bg-royal text-white" : "bg-light-blue text-royal-dark"
                        }`}
                      >
                        <ChevronDown className="h-4 w-4" />
                      </motion.span>
                    </button>
                    <AnimatePresence initial={false}>
                      {isOpen && (
                        <motion.div
                          id={`faq-panel-${i}`}
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: "auto", opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.26, ease: EASE }}
                        >
                          <p className="px-5 pb-5 text-sm leading-relaxed text-muted">{f.a}</p>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
            </div>
          </Reveal>
        </div>
      </section>

      {/* ---------- CONTACT CTA ---------- */}
      <section className="container-page pb-4 pt-16 md:pt-20">
        <Reveal>
          <div className="panel-brand relative overflow-hidden rounded-[2.25rem] px-6 py-14 text-center text-white shadow-[0_44px_96px_-40px_rgba(7,84,67,0.9)] md:px-14 md:py-16">
            <div className="pointer-events-none absolute inset-0 bg-grid opacity-15" aria-hidden="true" />
            <div className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-[#E5B94F]/30 blur-3xl animate-blob" aria-hidden="true" />
            <div className="pointer-events-none absolute -bottom-24 -left-12 h-64 w-64 rounded-full bg-[#DDEFE7]/25 blur-3xl animate-blob" style={{ animationDelay: "-6s" }} aria-hidden="true" />
            <svg className="pointer-events-none absolute -right-10 top-8 h-44 w-44 text-white/10 animate-spin-slow" viewBox="0 0 100 100" fill="none" aria-hidden="true">
              <circle cx="50" cy="50" r="46" stroke="currentColor" strokeWidth="1.5" strokeDasharray="5 7" />
            </svg>
            <svg className="pointer-events-none absolute -left-12 bottom-4 h-40 w-40 text-[#E5B94F]/20 animate-spin-slow" viewBox="0 0 100 100" fill="none" aria-hidden="true" style={{ animationDirection: "reverse" }}>
              <circle cx="50" cy="50" r="44" stroke="currentColor" strokeWidth="2" strokeDasharray="3 9" />
            </svg>

            <span className="relative inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-3.5 py-1.5 text-xs font-semibold text-white/90 backdrop-blur">
              <Sparkles className="h-3.5 w-3.5 text-[#E5B94F]" /> Your next chapter starts here
            </span>
            <h2 className="relative mx-auto mt-5 max-w-2xl font-display text-3xl font-extrabold leading-tight tracking-tight md:text-[2.75rem]">
              Ready to <span className="text-gold-gradient">learn, build</span> and innovate?
            </h2>
            <p className="relative mx-auto mt-4 max-w-xl text-[15px] leading-relaxed text-white/78">
              Apply today and our admissions team will guide you through the next steps for the coming cohort.
            </p>
            <div className="relative mt-8 flex flex-wrap justify-center gap-3">
              <Link href="/apply" className="btn btn-accent btn-lg group shine-sweep">
                Apply Now <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
              </Link>
              <Link href="/contact" className="btn btn-outline-light btn-lg">Talk to us</Link>
            </div>
          </div>
        </Reveal>
      </section>
    </>
  );
}
