"use client";
import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Suspense } from "react";
import { Eye, EyeOff, Mail, Lock, ShieldCheck, CalendarCheck, Award, ArrowLeft, AlertCircle, KeyRound, ArrowRight, Sparkles, Loader2, CheckCircle2 } from "lucide-react";
import { useAuth } from "@/components/AuthContext";

import { LogoMark } from "@/components/Logo";

const EASE = [0.22, 1, 0.36, 1] as const;
const DEST: Record<string, string> = { hr: "/hr", staff: "/staff", mentor: "/mentor", student: "/student" };

function LoginInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = searchParams.get("next");
  const { refresh, user, loading: authLoading } = useAuth();
  const reduce = useReducedMotion();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [mfa, setMfa] = useState("");
  const [showMfa, setShowMfa] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!authLoading && user?.role) router.replace(next || DEST[user.role] || "/student");
  }, [authLoading, user, router, next]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setLoading(true); setError("");
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include",
        body: JSON.stringify({ email: email.trim(), password, mfaToken: mfa || undefined }),
      });
      const json = await res.json();
      if (!res.ok) {
        const message = json.error || "Login failed. Check your details.";
        if (/mfa/i.test(message)) setShowMfa(true);
        setError(message);
        setLoading(false);
        return;
      }
      await refresh();
      router.replace(next || DEST[json.data?.role] || "/student");
    } catch {
      setError("Network error. Please try again.");
      setLoading(false);
    }
  };

  return (
    <div className="relative grid min-h-screen lg:grid-cols-[1.04fr_0.96fr]">
      {/* ---------- Brand panel (desktop) ---------- */}
      <aside className="relative hidden overflow-hidden bg-gradient-to-br from-[#2868a8] via-[#2f74b7] to-[#397fc1] p-10 text-white lg:flex lg:flex-col lg:justify-between xl:p-14">
        <div className="pointer-events-none absolute inset-0 bg-grid opacity-15" aria-hidden="true" />
        <div className="pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full bg-[#e3a94f]/30 blur-3xl animate-blob" aria-hidden="true" />
        <div className="pointer-events-none absolute -bottom-28 -left-16 h-96 w-96 rounded-full bg-white/15 blur-3xl animate-blob" style={{ animationDelay: "-6s" }} aria-hidden="true" />
        <svg className="pointer-events-none absolute right-10 top-24 h-40 w-40 text-white/20 animate-spin-slow" viewBox="0 0 100 100" fill="none" aria-hidden="true">
          <circle cx="50" cy="50" r="46" stroke="currentColor" strokeWidth="1" strokeDasharray="4 6" />
          <circle cx="50" cy="50" r="32" stroke="currentColor" strokeWidth="1" strokeDasharray="2 5" />
        </svg>

        <Link href="/" className="relative flex w-fit items-center gap-3" aria-label="SMIT BOOTCAMP home">
          <LogoMark className="h-11 w-11 shadow-xl shadow-[#203d59]/30" />
          <span className="leading-tight">
            <span className="block font-display text-[17px] font-extrabold tracking-tight">SMIT BOOTCAMP</span>
            <span className="block text-[10px] font-semibold uppercase tracking-[0.22em] text-white/70">Learn · Build · Innovate</span>
          </span>
        </Link>

        <div className="relative">
          <motion.h1 className="font-display text-4xl font-extrabold leading-[1.08] tracking-[-0.03em] xl:text-[3.4rem]" initial={reduce ? false : "hidden"} animate="show" variants={{ hidden: {}, show: { transition: { staggerChildren: 0.09, delayChildren: 0.12 } } }}>
            {["Learn.", "Build.", "Innovate."].map((w, i) => (
              <motion.span key={w} className={`block ${i === 2 ? "text-[#f3c987]" : ""}`} variants={{ hidden: { opacity: 0, y: 24 }, show: { opacity: 1, y: 0, transition: { duration: 0.6, ease: EASE } } }}>{w}</motion.span>
            ))}
          </motion.h1>
          <motion.p className="mt-5 max-w-md text-[15.5px] leading-relaxed text-white/80" initial={reduce ? false : { opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.4, ease: EASE }}>
            Sign in to your role-based portal and manage everything from admissions to graduation — attendance, assignments, projects and certificates.
          </motion.p>

          {/* Animated education illustration */}
          <motion.div className="relative mt-9 max-w-md" initial={reduce ? false : { opacity: 0, y: 22 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, delay: 0.5, ease: EASE }}>
            <div className="rounded-2xl border border-white/20 bg-white/10 p-5 backdrop-blur-md">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[10.5px] font-bold uppercase tracking-[0.18em] text-white/65">Daily Shift</p>
                  <p className="mt-1 font-display text-xl font-extrabold">5:00 PM – 11:00 PM</p>
                </div>
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/15"><CalendarCheck className="h-5 w-5" /></span>
              </div>
              <div className="mt-4 grid grid-cols-3 gap-2.5 text-center text-xs">
                {[["Check-in", "5:04 PM"], ["Check-out", "10:58 PM"], ["Duration", "5h 54m"]].map(([k, v]) => (
                  <div key={k} className="rounded-xl bg-white/10 py-2.5"><p className="text-[10px] text-white/65">{k}</p><p className="mt-0.5 text-[13px] font-bold tabular-nums">{v}</p></div>
                ))}
              </div>
            </div>
            <motion.div className="absolute -right-5 -top-6 hidden rounded-2xl border border-white/25 bg-white px-3.5 py-2.5 text-[#203d59] shadow-2xl xl:block" animate={reduce ? undefined : { y: [0, -9, 0] }} transition={{ duration: 5, repeat: Infinity, ease: "easeInOut" }}>
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#26896a]/12 text-[#26896a]"><CheckCircle2 className="h-4 w-4" /></span>
                <div><p className="text-[12px] font-bold">Attendance saved</p><p className="text-[10px] text-[#60758a]">GPS evidence recorded</p></div>
              </div>
            </motion.div>
            <motion.div className="absolute -bottom-7 -left-4 hidden rounded-2xl border border-white/25 bg-white px-3.5 py-2.5 text-[#203d59] shadow-2xl xl:block" animate={reduce ? undefined : { y: [0, 8, 0] }} transition={{ duration: 5.6, repeat: Infinity, ease: "easeInOut", delay: 0.8 }}>
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#397fc1]/12 text-[#2868a8]"><Award className="h-4 w-4" /></span>
                <div><p className="text-[12px] font-bold">Certificate verified</p><p className="text-[10px] text-[#60758a]">Unique ID check passed</p></div>
              </div>
            </motion.div>
          </motion.div>

          <div className="mt-14 grid gap-2.5">
            {[
              { icon: ShieldCheck, t: "Secure role-based access for HR, Staff, Mentors and Students" },
              { icon: CalendarCheck, t: "Daily attendance with shift timing and check-in / check-out" },
              { icon: Award, t: "Assignments, results and verifiable certificates" },
            ].map((f) => (
              <div key={f.t} className="flex items-center gap-3 text-sm text-white/85">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/12"><f.icon className="h-4 w-4" /></span>{f.t}
              </div>
            ))}
          </div>
        </div>

        <p className="relative text-xs text-white/55">© {new Date().getFullYear()} SMIT BOOTCAMP. All rights reserved.</p>
      </aside>

      {/* ---------- Form panel ---------- */}
      <main className="relative flex min-h-screen flex-col bg-bg overflow-hidden">
        <div className="pointer-events-none absolute inset-0" aria-hidden="true">
          <div className="absolute -left-24 top-1/3 h-72 w-72 rounded-full bg-[#397fc1]/12 blur-3xl animate-blob" />
          <div className="absolute right-0 bottom-1/4 h-80 w-80 rounded-full bg-[#e3a94f]/10 blur-3xl animate-blob" style={{ animationDelay: "-5s" }} />
          <div className="absolute inset-0 bg-grid opacity-40" />
        </div>
        {/* Mobile / tablet header: compact brand + welcome band */}
        <div className="relative overflow-hidden bg-gradient-to-br from-[#2868a8] via-[#2f74b7] to-[#397fc1] px-5 pb-14 pt-5 text-white lg:hidden">
          <div className="pointer-events-none absolute -right-10 -top-12 h-44 w-44 rounded-full bg-[#e3a94f]/30 blur-2xl" aria-hidden="true" />
          <div className="relative flex items-center justify-between">
            <Link href="/" className="flex items-center gap-2.5" aria-label="SMIT BOOTCAMP home">
              <LogoMark className="h-9 w-9" />
              <span className="font-display text-[15px] font-extrabold tracking-tight">SMIT BOOTCAMP</span>
            </Link>
          </div>
          <div className="relative mt-7">
            <p className="text-[10.5px] font-bold uppercase tracking-[0.22em] text-white/70">Learn · Build · Innovate</p>
            <h1 className="mt-2 font-display text-[1.75rem] font-extrabold leading-tight tracking-tight">Welcome back</h1>
            <p className="mt-1.5 max-w-xs text-[13px] text-white/80">Sign in to your SMIT BOOTCAMP portal.</p>
          </div>
        </div>

        <div className="relative flex flex-1 items-start justify-center px-4 pb-10 sm:px-8 lg:items-center lg:px-12">
          <div className="-mt-9 w-full max-w-[26.5rem] lg:mt-0">
            {/* Desktop top bar */}
            <div className="mb-6 hidden items-center justify-between lg:flex">
              <Link href="/" className="inline-flex items-center gap-1.5 text-sm text-muted transition hover:text-royal-dark dark:hover:text-royal"><ArrowLeft className="h-4 w-4" /> Back to website</Link>
            </div>

            <motion.div className="relative card glass p-6 shadow-[0_40px_90px_-36px_rgba(40,104,168,0.6)] ring-1 ring-white/60 sm:p-8" initial={reduce ? false : { opacity: 0, y: 18, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: 0.55, delay: 0.05, ease: EASE }}>
              <div className="hidden lg:block">
                <span className="icon-tile"><Sparkles className="h-5 w-5" /></span>
                <h2 className="mt-4 font-display text-[1.65rem] font-extrabold tracking-tight text-primary">Welcome back</h2>
                <p className="mt-1 text-sm text-muted">Sign in to access your dashboard.</p>
              </div>

              <form onSubmit={submit} className="mt-5 space-y-4 lg:mt-6" noValidate>
                <div>
                  <label className="label" htmlFor="email">Email address</label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                    <input id="email" className="input h-12 pl-10" type="email" autoComplete="email" inputMode="email" placeholder="you@example.com" required value={email} onChange={(e) => { setEmail(e.target.value); if (error) setError(""); }} aria-invalid={!!error} />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between">
                    <label className="label" htmlFor="password">Password</label>
                    <Link href="/forgot-password" className="mb-1.5 text-xs font-semibold text-royal-dark transition hover:underline dark:text-royal">Forgot password?</Link>
                  </div>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                    <input id="password" className="input h-12 pl-10 pr-12" type={show ? "text" : "password"} autoComplete="current-password" placeholder="Enter your password" required value={password} onChange={(e) => { setPassword(e.target.value); if (error) setError(""); }} aria-invalid={!!error} />
                    <button type="button" className="absolute right-2 top-1/2 -translate-y-1/2 rounded-xl p-2 text-muted transition hover:bg-light-blue hover:text-primary" onClick={() => setShow((v) => !v)} aria-label={show ? "Hide password" : "Show password"} aria-pressed={show}>
                      <AnimatePresence mode="wait" initial={false}>
                        <motion.span key={show ? "on" : "off"} initial={{ opacity: 0, scale: 0.7 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.7 }} transition={{ duration: 0.14 }} className="block">
                          {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </motion.span>
                      </AnimatePresence>
                    </button>
                  </div>
                </div>

                {/* MFA: shown when needed or opened by the user */}
                {!showMfa ? (
                  <button type="button" onClick={() => setShowMfa(true)} className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted transition hover:text-royal-dark dark:hover:text-royal">
                    <KeyRound className="h-3.5 w-3.5" /> Sign in with an authenticator code (HR)
                  </button>
                ) : (
                  <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} transition={{ duration: 0.22, ease: EASE }} className="overflow-hidden">
                    <label className="label" htmlFor="mfa">Authenticator code <span className="font-normal text-muted">(6 digits)</span></label>
                    <input id="mfa" className="input h-12 tracking-[0.4em] tabular-nums" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={mfa} onChange={(e) => setMfa(e.target.value.replace(/\D/g, ""))} placeholder="000000" autoFocus />
                  </motion.div>
                )}

                <AnimatePresence>
                  {error && (
                    <motion.div role="alert" initial={{ opacity: 0, y: -6, height: 0 }} animate={{ opacity: 1, y: 0, height: "auto" }} exit={{ opacity: 0, y: -6, height: 0 }} transition={{ duration: 0.2 }} className="overflow-hidden">
                      <div className="flex items-start gap-2.5 rounded-xl border border-[#c94747]/25 bg-[#c94747]/8 px-3.5 py-3 text-sm text-[#a83a3a] dark:text-[#f0a3a3]">
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> <span>{error}</span>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                <button type="submit" className="btn btn-primary h-12 w-full text-[15px] font-semibold" disabled={loading}>
                  {loading ? <><Loader2 className="h-4 w-4 animate-spin" /> Signing in…</> : <>Sign In <ArrowRight className="h-4 w-4" /></>}
                </button>
              </form>

              <div className="mt-6 rounded-xl border border-border/70 bg-light-blue/60 px-4 py-3 text-center text-xs leading-relaxed text-muted">
                Need access or help with your password? Contact your administrator.
              </div>
            </motion.div>

            <p className="mt-5 text-center text-sm text-muted">
              New here? <Link href="/apply" className="font-semibold text-royal-dark hover:underline dark:text-royal">Apply for a bootcamp</Link>
            </p>

            <div className="mt-6 flex items-center justify-center gap-4 text-xs text-muted lg:hidden">
              <Link href="/" className="inline-flex items-center gap-1.5 transition hover:text-royal-dark dark:hover:text-royal"><ArrowLeft className="h-3.5 w-3.5" /> Back to website</Link>
              <span className="h-3 w-px bg-border" />
              <Link href="/verify" className="transition hover:text-royal-dark dark:hover:text-royal">Verify a certificate</Link>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

export default function Login() {
  return (
    <Suspense fallback={null}>
      <LoginInner />
    </Suspense>
  );
}
