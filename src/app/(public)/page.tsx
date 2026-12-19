"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowRight, Code, Smartphone, BarChart3, Palette, BookOpen, Sparkles, CheckCircle2,
  CalendarCheck, ClipboardList, Award, ShieldCheck, Users, FileCheck2, GraduationCap,
  Rocket, Lightbulb, MessageSquareText, MapPin, Clock, ChevronDown, Star, BadgeCheck, UserCheck, Download,
} from "lucide-react";
import { Reveal, StaggerGroup, StaggerItem } from "@/components/motion/Reveal";
import { CountUp } from "@/components/motion/CountUp";
import { HeroIllustration } from "@/components/home/HeroIllustration";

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
  { q: "Can I install the portal as an app?", a: "Yes. Use the Install App button in the top bar. On Android use the browser install prompt; on iPhone use Share → Add to Home Screen." },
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

  const headlineWords = ["Learn.", "Build."];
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
      <section className="hero-glow relative overflow-hidden">
        <div className="pointer-events-none absolute inset-0" aria-hidden="true">
          <div className="absolute -left-32 top-10 h-[28rem] w-[28rem] rounded-full bg-[#1769E0]/20 blur-3xl animate-blob" />
          <div className="absolute right-0 top-0 h-[30rem] w-[30rem] rounded-full bg-[#e3a94f]/18 blur-3xl animate-blob" style={{ animationDelay: "-6s" }} />
          <div className="absolute bottom-0 left-1/3 h-72 w-72 rounded-full bg-[#1256B8]/15 blur-3xl animate-blob" style={{ animationDelay: "-11s" }} />
        </div>
        <div className="pointer-events-none absolute inset-0 bg-grid opacity-60" aria-hidden="true" />
        <div className="pointer-events-none absolute -left-24 top-24 h-72 w-72 rounded-full bg-[#1769E0]/15 blur-3xl animate-blob" aria-hidden="true" />
        <div className="pointer-events-none absolute right-0 top-0 h-80 w-80 rounded-full bg-[#e3a94f]/15 blur-3xl animate-blob" style={{ animationDelay: "-7s" }} aria-hidden="true" />

        <div className="container-page relative grid items-center gap-14 pb-20 pt-14 md:grid-cols-[1.05fr_0.95fr] md:pb-28 md:pt-20 lg:gap-10">
          <div>
            <motion.span
              className="inline-flex items-center gap-2 rounded-full border border-royal/20 bg-card/80 px-3.5 py-1.5 text-xs font-semibold text-royal-dark shadow-sm backdrop-blur dark:text-royal"
              initial={reduce ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: EASE }}
            >
              <span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent opacity-70" /><span className="relative inline-flex h-2 w-2 rounded-full bg-accent" /></span>
              Admissions open — apply for the next cohort
            </motion.span>

            <h1 className="mt-6 font-display text-[2.6rem] font-extrabold leading-[1.04] tracking-[-0.035em] text-primary sm:text-6xl lg:text-[4.2rem]">
              {headlineWords.map((w, i) => (
                <motion.span key={w} className="mr-3 inline-block" initial={reduce ? false : { opacity: 0, y: 28 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.65, delay: 0.08 + i * 0.1, ease: EASE }}>
                  {w}
                </motion.span>
              ))}
              <br />
              <motion.span className="gradient-text inline-block pb-1" initial={reduce ? false : { opacity: 0, y: 28 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, delay: 0.3, ease: EASE }}>
                Innovate.
              </motion.span>
            </h1>

            <motion.p className="mt-5 max-w-xl text-base leading-relaxed text-muted sm:text-[1.075rem]" initial={reduce ? false : { opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.4, ease: EASE }}>
              SMIT BOOTCAMP brings the whole learning journey into one welcoming platform. Discover a program, apply online, attend daily classes, submit assignments, build projects and earn verifiable certificates.
            </motion.p>

            <motion.div className="mt-8 flex flex-wrap gap-3" initial={reduce ? false : { opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.5, ease: EASE }}>
              <Link href="/apply" className="btn btn-primary btn-lg group">Apply Now <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" /></Link>
              <Link href="/bootcamps" className="btn btn-secondary btn-lg">Explore Bootcamps</Link>
              <a href="/downloads/smit-bootcamp-android.apk" download className="btn btn-secondary btn-lg">
                <Download className="h-4 w-4" /> Download Android App (.APK)
              </a>
            </motion.div>

            <motion.ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2.5 text-sm text-muted" initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.6, delay: 0.65 }}>
              {["Role-based portals for every team", "Daily check-in & check-out", "Verifiable certificates"].map((t) => (
                <li key={t} className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-success" /> {t}</li>
              ))}
            </motion.ul>
          </div>

          <motion.div initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.7, delay: 0.2 }}>
            <HeroIllustration />
          </motion.div>
        </div>
      </section>

      {/* ---------- PLATFORM PILLARS ---------- */}
      <section className="container-page py-16 md:py-24">
        <Reveal className="mx-auto max-w-2xl text-center">
          <p className="eyebrow justify-center"><Sparkles className="h-3.5 w-3.5" /> The Platform</p>
          <h2 className="section-title mt-3">Everything a bootcamp needs, in one calm place</h2>
          <p className="mt-3.5 text-[15px] leading-relaxed text-muted">From the first application to the final certificate — each module is connected so students, mentors, staff and management always see the same real data.</p>
        </Reveal>
        <StaggerGroup className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {platformPillars.map((f) => (
            <StaggerItem key={f.title}>
              <div className="card card-hover group h-full p-6">
                <span className="icon-tile transition-colors duration-300 group-hover:bg-royal group-hover:text-white"><f.icon className="h-5 w-5" /></span>
                <h3 className="mt-4 text-[16.5px] font-bold text-primary">{f.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">{f.desc}</p>
              </div>
            </StaggerItem>
          ))}
        </StaggerGroup>
      </section>

      {/* ---------- FEATURED BOOTCAMPS ---------- */}
      <section className="border-y border-border/70 bg-card/50">
        <div className="container-page py-16 md:py-24">
          <Reveal className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="eyebrow">Programs</p>
              <h2 className="section-title mt-2">Find your bootcamp</h2>
              <p className="mt-3 max-w-xl text-[15px] text-muted">Choose a program and apply online. Program details are confirmed by the admissions team.</p>
            </div>
            <Link href="/bootcamps" className="btn btn-secondary btn-sm group">View all bootcamps <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" /></Link>
          </Reveal>

          {bootcampsLoading ? (
            <div className="mt-10 grid gap-5 md:grid-cols-3">{[1, 2, 3].map((i) => <div key={i} className="skeleton h-64" />)}</div>
          ) : bootcamps.length === 0 ? (
            <Reveal className="card mt-10 p-10 text-center">
              <span className="icon-tile mx-auto"><BookOpen className="h-5 w-5" /></span>
              <p className="mt-4 font-bold text-primary">Bootcamps will be listed here soon.</p>
              <p className="mt-1.5 text-sm text-muted">You can still submit an application and our team will guide you to the right program.</p>
              <Link href="/apply" className="btn btn-primary mt-5">Apply Now</Link>
            </Reveal>
          ) : (
            <StaggerGroup className="mt-10 grid gap-5 md:grid-cols-3">
              {bootcamps.slice(0, 3).map((b) => {
                const Icon = bootcampIcon(b.name);
                return (
                  <StaggerItem key={b._id} className="h-full">
                    <div className="card card-hover group flex h-full flex-col overflow-hidden">
                      <div className="relative h-32 overflow-hidden bg-gradient-to-br from-[#1256B8] via-[#1769E0] to-[#4a90cf]">
                        <div className="absolute inset-0 bg-grid opacity-25" />
                        <div className="absolute -right-6 -top-8 h-32 w-32 rounded-full bg-white/10" />
                        <div className="absolute bottom-4 left-5 flex items-center gap-3 text-white">
                          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/18 backdrop-blur"><Icon className="h-5.5 w-5.5" /></span>
                          <span className="rounded-full bg-white/15 px-3 py-1 text-[11px] font-semibold">{b.durationWeeks ? `${b.durationWeeks} weeks` : "Flexible duration"}</span>
                        </div>
                      </div>
                      <div className="flex flex-1 flex-col p-6">
                        <h3 className="font-display text-lg font-extrabold text-primary transition-colors group-hover:text-royal-dark dark:group-hover:text-royal">{b.name}</h3>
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

      {/* ---------- LEARNING JOURNEY ---------- */}
      <section className="container-page py-16 md:py-24">
        <Reveal className="mx-auto max-w-2xl text-center">
          <p className="eyebrow justify-center">Learning Journey</p>
          <h2 className="section-title mt-3">From application to graduation</h2>
          <p className="mt-3.5 text-[15px] text-muted">Four clear steps. No confusion about what comes next.</p>
        </Reveal>
        <div className="relative mt-12">
          <div className="pointer-events-none absolute left-0 right-0 top-[3.2rem] hidden h-px bg-gradient-to-r from-transparent via-royal/30 to-transparent lg:block" aria-hidden="true" />
          <StaggerGroup className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4" stagger={0.12}>
            {journey.map((s) => (
              <StaggerItem key={s.step}>
                <div className="card card-hover relative h-full p-6 pt-8 text-center">
                  <span className="absolute left-1/2 top-0 -translate-x-1/2 -translate-y-1/2 rounded-full border border-royal/20 bg-card px-3.5 py-1 text-[11px] font-extrabold tracking-widest text-royal-dark shadow-sm dark:text-royal">{s.step}</span>
                  <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#1256B8] to-[#1769E0] text-white shadow-lg shadow-[#1256B8]/25"><s.icon className="h-5.5 w-5.5" /></span>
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
        <div className="pointer-events-none absolute -right-20 top-10 h-72 w-72 rounded-full bg-[#e3a94f]/15 blur-3xl" aria-hidden="true" />
        <div className="container-page relative grid gap-12 py-16 md:py-24 lg:grid-cols-[0.9fr_1.1fr] lg:items-center">
          <Reveal>
            <p className="eyebrow">Teaching Methodology</p>
            <h2 className="section-title mt-3">Structured learning that feels human</h2>
            <p className="mt-4 text-[15px] leading-relaxed text-muted">Good teaching is more than content. We combine a steady rhythm, practical work and feedback from mentors so every learner moves forward with confidence.</p>
            <div className="mt-7 rounded-2xl border border-border bg-card p-5">
              <div className="flex items-center gap-3">
                <span className="icon-tile"><Clock className="h-5 w-5" /></span>
                <div>
                  <p className="text-sm font-bold text-primary">One clear daily shift</p>
                  <p className="text-xs text-muted">Evening sessions in Asia/Karachi time. Set by HR in the attendance policy.</p>
                </div>
              </div>
              <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-light-blue">
                <motion.div className="h-full rounded-full bg-gradient-to-r from-[#1256B8] via-[#1769E0] to-[#e3a94f]" initial={reduce ? { width: "100%" } : { width: 0 }} whileInView={{ width: "100%" }} viewport={{ once: true }} transition={{ duration: 1.2, ease: EASE }} />
              </div>
            </div>
            <Link href="/about" className="btn btn-secondary mt-7">Our approach <ArrowRight className="h-4 w-4" /></Link>
          </Reveal>
          <StaggerGroup className="grid gap-4 sm:grid-cols-2">
            {methods.map((m) => (
              <StaggerItem key={m.title}>
                <div className="card card-hover h-full p-6">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-royal-dark shadow-sm ring-1 ring-royal/10 dark:bg-[#1f2e3f] dark:text-royal"><m.icon className="h-5 w-5" /></span>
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
              <p className="eyebrow">Mentors</p>
              <h2 className="section-title mt-2">Learn from people who build</h2>
              <p className="mt-3 max-w-xl text-[15px] text-muted">Mentors guide batches, review work and share practical experience.</p>
            </div>
            <Link href="/mentors" className="btn btn-secondary btn-sm group">All mentors <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" /></Link>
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
                      <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-[#1256B8] to-[#1769E0] font-display text-lg font-extrabold text-white shadow-lg shadow-[#1256B8]/25">{m.name?.split(" ").map((w: string) => w[0]).slice(0, 2).join("").toUpperCase()}</span>
                    )}
                    <div className="min-w-0">
                      <h3 className="truncate font-display text-[16px] font-bold text-primary transition-colors group-hover:text-royal-dark dark:group-hover:text-royal">{m.name}</h3>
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
        <section className="border-y border-border/70 bg-card/50">
          <div className="container-page py-16 md:py-24">
            <Reveal className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="eyebrow">Student Work</p>
                <h2 className="section-title mt-2">Projects built by learners</h2>
                <p className="mt-3 max-w-xl text-[15px] text-muted">Completed projects from the platform. Real work, real feedback.</p>
              </div>
              <Link href="/projects" className="btn btn-secondary btn-sm group">All projects <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" /></Link>
            </Reveal>
            <StaggerGroup className="mt-10 grid gap-5 md:grid-cols-3">
              {projects.slice(0, 3).map((p) => (
                <StaggerItem key={p._id} className="h-full">
                  <div className="card card-hover flex h-full flex-col p-6">
                    <div className="flex items-start justify-between gap-3">
                      <span className="icon-tile"><Rocket className="h-5 w-5" /></span>
                      {typeof p.score === "number" && <span className="rounded-full bg-[#16A36A]/12 px-3 py-1 text-xs font-bold text-success">Score {p.score}</span>}
                    </div>
                    <h3 className="mt-4 font-display text-[16px] font-bold text-primary">{p.title}</h3>
                    <p className="mt-2 line-clamp-3 flex-1 text-sm leading-relaxed text-muted">{p.description || "Project details are shared by the student."}</p>
                    <p className="mt-4 border-t border-border pt-4 text-xs font-semibold text-muted">Built by <span className="text-primary">{p.studentId?.name || "SMIT BOOTCAMP student"}</span></p>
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
          <Reveal className="mx-auto max-w-2xl text-center">
            <p className="eyebrow justify-center"><BadgeCheck className="h-3.5 w-3.5" /> Verified Achievements</p>
            <h2 className="section-title mt-3">Real numbers from the platform</h2>
            <p className="mt-3.5 text-[15px] text-muted">These counts come directly from the live database. Nothing is inflated.</p>
          </Reveal>
          <StaggerGroup className="mt-10 grid grid-cols-2 gap-4 lg:grid-cols-5">
            {statItems.map((s) => (
              <StaggerItem key={s.label}>
                <div className="card card-hover flex h-full flex-col items-center p-6 text-center">
                  <span className="icon-tile"><s.icon className="h-5 w-5" /></span>
                  <p className="mt-4 font-display text-3xl font-extrabold tracking-tight text-primary"><CountUp value={s.value} /></p>
                  <p className="mt-1 text-xs font-medium leading-snug text-muted">{s.label}</p>
                </div>
              </StaggerItem>
            ))}
          </StaggerGroup>
          <Reveal className="mt-8 text-center">
            <Link href="/verify" className="btn btn-secondary btn-sm"><ShieldCheck className="h-4 w-4" /> Verify a certificate</Link>
          </Reveal>
        </section>
      )}

      {/* ---------- SPONSORS (only when real records exist) ---------- */}
      {sponsors.length > 0 && (
        <section className="border-y border-border/70 bg-light-blue/40">
          <div className="container-page py-14 md:py-20">
            <Reveal className="text-center">
              <p className="eyebrow justify-center">Partners</p>
              <h2 className="section-title mt-3">Sponsors &amp; supporters</h2>
            </Reveal>
            <StaggerGroup className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {sponsors.slice(0, 6).map((sp) => (
                <StaggerItem key={sp._id}>
                  <div className="card card-hover flex h-full items-center gap-4 p-5">
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#1256B8] to-[#1769E0] font-display text-base font-extrabold text-white">{sp.name?.slice(0, 2).toUpperCase()}</span>
                    <div className="min-w-0">
                      <p className="truncate font-bold text-primary">{sp.name}</p>
                      {sp.tier && <p className="text-xs text-muted">{sp.tier} partner</p>}
                    </div>
                    <Star className="ml-auto h-4 w-4 shrink-0 text-accent" />
                  </div>
                </StaggerItem>
              ))}
            </StaggerGroup>
            <Reveal className="mt-7 text-center"><Link href="/sponsors" className="text-sm font-semibold text-royal-dark hover:underline dark:text-royal">See all sponsors</Link></Reveal>
          </div>
        </section>
      )}

      {/* ---------- EVENTS ---------- */}
      {events.length > 0 && (
        <section className="container-page py-16 md:py-24">
          <Reveal className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="eyebrow">Events</p>
              <h2 className="section-title mt-2">Upcoming on campus</h2>
            </div>
            <Link href="/events" className="btn btn-secondary btn-sm group">All events <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" /></Link>
          </Reveal>
          <StaggerGroup className="mt-10 grid gap-5 md:grid-cols-2">
            {events.slice(0, 2).map((ev) => {
              const date = new Date(ev.startsAt);
              return (
                <StaggerItem key={ev._id}>
                  <div className="card card-hover flex h-full items-start gap-5 p-6">
                    <div className="flex h-16 w-16 shrink-0 flex-col items-center justify-center rounded-2xl bg-gradient-to-br from-[#1256B8] to-[#1769E0] text-white shadow-lg shadow-[#1256B8]/20">
                      <span className="font-display text-xl font-extrabold leading-none">{date.getDate()}</span>
                      <span className="mt-0.5 text-[10px] font-semibold uppercase tracking-wider text-white/80">{date.toLocaleString("en", { month: "short" })}</span>
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-display text-[16.5px] font-bold text-primary">{ev.title}</h3>
                      <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-muted">{ev.description}</p>
                      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
                        <span className="flex items-center gap-1.5"><Clock className="h-3.5 w-3.5" /> {date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
                        {ev.location && <span className="flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5" /> {ev.location}</span>}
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
      <section className="border-t border-border/70 bg-card/50">
        <div className="container-page grid gap-10 py-16 md:py-24 lg:grid-cols-[0.8fr_1.2fr]">
          <Reveal>
            <p className="eyebrow">FAQ</p>
            <h2 className="section-title mt-3">Questions? Start here.</h2>
            <p className="mt-4 text-[15px] leading-relaxed text-muted">Short answers to the things people ask most. Need something else? We are one message away.</p>
            <Link href="/contact" className="btn btn-secondary mt-6"><MessageSquareText className="h-4 w-4" /> Contact us</Link>
          </Reveal>
          <Reveal delay={0.1}>
            <div className="space-y-3">
              {faqs.map((f, i) => {
                const isOpen = openFaq === i;
                return (
                  <div key={f.q} className={`overflow-hidden rounded-2xl border bg-card transition-colors ${isOpen ? "border-royal/35 shadow-[0_14px_36px_-24px_rgba(40,104,168,0.5)]" : "border-border"}`}>
                    <button className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left" onClick={() => setOpenFaq(isOpen ? null : i)} aria-expanded={isOpen} aria-controls={`faq-panel-${i}`}>
                      <span className="text-[15px] font-semibold text-primary">{f.q}</span>
                      <motion.span animate={{ rotate: isOpen ? 180 : 0 }} transition={{ duration: 0.22 }} className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${isOpen ? "bg-royal text-white" : "bg-light-blue text-royal-dark dark:text-royal"}`}>
                        <ChevronDown className="h-4 w-4" />
                      </motion.span>
                    </button>
                    <AnimatePresence initial={false}>
                      {isOpen && (
                        <motion.div id={`faq-panel-${i}`} initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.26, ease: EASE }}>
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
          <div className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-[#1256B8] via-[#1769E0] to-[#1769E0] px-6 py-14 text-center text-white shadow-[0_36px_80px_-36px_rgba(40,104,168,0.8)] md:px-14 md:py-16">
            <div className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-[#e3a94f]/30 blur-3xl animate-blob" aria-hidden="true" />
            <div className="pointer-events-none absolute -bottom-24 -left-12 h-64 w-64 rounded-full bg-white/15 blur-3xl animate-blob" style={{ animationDelay: "-6s" }} aria-hidden="true" />
            <div className="pointer-events-none absolute inset-0 bg-grid opacity-15" aria-hidden="true" />
            <span className="relative inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-3.5 py-1.5 text-xs font-semibold text-white/90 backdrop-blur"><Sparkles className="h-3.5 w-3.5" /> Your next chapter starts here</span>
            <h2 className="relative mx-auto mt-5 max-w-2xl font-display text-3xl font-extrabold leading-tight tracking-tight md:text-[2.75rem]">Ready to learn, build and innovate?</h2>
            <p className="relative mx-auto mt-4 max-w-xl text-[15px] leading-relaxed text-white/80">Apply today and our admissions team will guide you through the next steps for the coming cohort.</p>
            <div className="relative mt-8 flex flex-wrap justify-center gap-3">
              <Link href="/apply" className="btn btn-white btn-lg group">Apply Now <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" /></Link>
              <Link href="/contact" className="btn btn-outline-light btn-lg">Talk to us</Link>
            </div>
          </div>
        </Reveal>
      </section>
    </>
  );
}
