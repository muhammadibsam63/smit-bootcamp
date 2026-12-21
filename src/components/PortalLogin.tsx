"use client";
import { useEffect, useRef, useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import {
  Eye, EyeOff, Mail, Lock, ShieldCheck, ArrowLeft, AlertCircle, KeyRound,
  Loader2, ArrowRight, GraduationCap, Briefcase, BookOpen, QrCode,
  FolderKanban, Award, TrendingUp, LifeBuoy,
} from "@/components/icons";
import { useAuth } from "@/components/AuthContext";
import { LogoMark } from "@/components/Logo";
import { ROLE_HOME, resolvePortalTab, type Portal } from "@/lib/portal";

/* Premium Emerald identity (login screens) */
const C = {
  deep: "#064E3B", primary: "#087F62", forest: "#116B53", mint: "#DCEFE7",
  ivory: "#F7F7F2", gold: "#E8B94F", text: "#172B26", secondary: "#718078",
  border: "#E4EAE5", error: "#C94C4C", success: "#16845D",
} as const;

const COPY = {
  staff: {
    badge: "HR · MENTOR · STAFF",
    heading: "Welcome Back",
    description: "Access your secure workspace and continue your work.",
    emailHelper: "Use your registered work email.",
    button: "Sign In",
    assistance: "Accounts are created by the HR team only. Need access or help with your password? Contact your administrator.",
    icon: Briefcase,
  },
  student: {
    badge: "STUDENT PORTAL",
    heading: "Welcome Back, Student",
    description: "Continue your learning journey with SMIT BOOTCAMP.",
    emailHelper: "Use your registered student email.",
    button: "Student Sign In",
    assistance: "Student accounts are created by the HR team after admission. Need help signing in? Contact student support.",
    icon: GraduationCap,
  },
} as const;

const FEATURES = [
  { icon: BookOpen, title: "Learning", text: "Bootcamps and guided tracks" },
  { icon: QrCode, title: "Attendance", text: "Secure personal QR check-in" },
  { icon: FolderKanban, title: "Projects", text: "Build and showcase real work" },
  { icon: Award, title: "Certificates", text: "Verified achievement records" },
] as const;

function PortalLoginInner({ initialPortal }: { initialPortal?: Portal }) {
  const searchParams = useSearchParams();
  const [portal, setPortal] = useState<Portal>(() =>
    resolvePortalTab(searchParams.get("portal"), initialPortal ?? "staff"));
  const copy = COPY[portal];
  const router = useRouter();
  const rawNext = searchParams.get("next");
  const next = rawNext && /^\/(hr|staff|mentor|student)(\/|$)/.test(rawNext) ? rawNext : null;
  const { refresh, user, loading: authLoading } = useAuth();
  const reduce = useReducedMotion();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [mfa, setMfa] = useState("");
  const [showMfa, setShowMfa] = useState(false);
  const [error, setError] = useState("");
  const [fieldError, setFieldError] = useState<{ email?: string; password?: string }>({});
  const [loading, setLoading] = useState(false);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const switchPortal = (nextPortal: Portal) => {
    if (nextPortal === portal) return;
    setPortal(nextPortal);
    setError(""); setFieldError({}); setMfa(""); setShowMfa(false);
  };

  const onTabKeyDown = (e: React.KeyboardEvent) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    const target: Portal = portal === "staff" ? "student" : "staff";
    switchPortal(target);
    tabRefs.current[target === "staff" ? 0 : 1]?.focus();
  };

  useEffect(() => {
    if (!authLoading && user?.role)
      router.replace(next || ROLE_HOME[user.role as keyof typeof ROLE_HOME] || "/student");
  }, [authLoading, user, router, next]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    const errors: typeof fieldError = {};
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) errors.email = "Enter a valid email address.";
    if (!password) errors.password = "Enter your password.";
    setFieldError(errors);
    if (Object.keys(errors).length) return;
    setLoading(true); setError("");
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include",
        body: JSON.stringify({ email: email.trim(), password, portal, mfaToken: mfa || undefined }),
      });
      const json = await res.json();
      if (!res.ok) {
        const message = json.error || "Login failed. Check your details.";
        if (/mfa|authenticator/i.test(message)) setShowMfa(true);
        setError(message);
        setLoading(false);
        return;
      }
      await refresh();
      router.replace(next || ROLE_HOME[json.data?.role as keyof typeof ROLE_HOME] || "/student");
    } catch {
      setError("Network error. Please try again.");
      setLoading(false);
    }
  };

  const Icon = copy.icon;
  const inputCls = (invalid?: string) =>
    `h-[52px] w-full rounded-2xl border bg-white pl-11 pr-4 text-[15px] outline-none transition placeholder:text-[#9db3a8] focus:ring-4 disabled:opacity-60 ${
      invalid
        ? "border-[#C94C4C] focus:border-[#C94C4C] focus:ring-[#C94C4C]/10"
        : "border-[#E4EAE5] focus:border-[#087F62] focus:ring-[#087F62]/12"
    }`;

  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.05fr_0.95fr]" style={{ background: C.ivory, color: C.text }}>
      {/* ── Left: brand experience (desktop) ─────────────────────────── */}
      <aside className="relative hidden overflow-hidden text-white lg:flex lg:flex-col lg:justify-between lg:p-12 xl:p-16"
        style={{ background: `linear-gradient(155deg, ${C.deep} 0%, ${C.forest} 52%, ${C.primary} 115%)` }}>
        <div className="pointer-events-none absolute -right-32 -top-32 h-96 w-96 rounded-full opacity-25 blur-3xl" style={{ background: C.mint }} aria-hidden="true" />
        <div className="pointer-events-none absolute -bottom-40 -left-24 h-80 w-80 rounded-full opacity-20 blur-3xl" style={{ background: C.gold }} aria-hidden="true" />
        <div className="pointer-events-none absolute right-16 top-1/3 h-40 w-40 rounded-full border border-white/10" aria-hidden="true" />
        <div className="pointer-events-none absolute right-28 top-[38%] h-24 w-24 rounded-full border border-white/10" aria-hidden="true" />

        <motion.div className="relative" initial={reduce ? false : { opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
          <Link href="/" className="flex w-fit items-center gap-3" aria-label="SMIT BOOTCAMP home">
            <LogoMark className="h-12 w-12 shadow-xl" />
            <span className="leading-tight">
              <span className="block font-display text-lg font-extrabold tracking-tight">SMIT BOOTCAMP</span>
              <span className="block text-[10px] font-semibold uppercase tracking-[0.24em] text-white/70">Learn · Build · Innovate</span>
            </span>
          </Link>
        </motion.div>

        <motion.div className="relative max-w-xl" initial={reduce ? false : { opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.08 }}>
          <span className="block h-1 w-14 rounded-full" style={{ background: C.gold }} aria-hidden="true" />
          <h1 className="mt-6 font-display text-5xl font-extrabold leading-[1.06] tracking-[-0.03em] xl:text-6xl">
            Learn. Build. <span style={{ color: C.gold }}>Innovate.</span>
          </h1>
          <p className="mt-5 max-w-md text-base leading-relaxed text-white/85">
            One secure platform for bootcamps, attendance, projects and certificates — for students, mentors, staff and HR.
          </p>

          <div className="mt-10 grid max-w-lg grid-cols-2 gap-3">
            {FEATURES.map((f, i) => (
              <motion.div key={f.title}
                initial={reduce ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, delay: 0.18 + i * 0.07 }}
                className="rounded-2xl border border-white/12 bg-white/[0.07] p-4 backdrop-blur-sm">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl" style={{ background: "rgba(220,239,231,0.16)", color: C.mint }}>
                  <f.icon className="h-4 w-4" />
                </span>
                <p className="mt-3 font-display text-sm font-bold">{f.title}</p>
                <p className="mt-0.5 text-xs leading-relaxed text-white/70">{f.text}</p>
              </motion.div>
            ))}
          </div>

          <div className="mt-8 inline-flex items-center gap-2.5 rounded-full border border-white/15 bg-white/[0.07] py-2 pl-2.5 pr-4 text-sm font-medium text-white/90">
            <span className="flex h-7 w-7 items-center justify-center rounded-full" style={{ background: C.mint, color: C.deep }}>
              <ShieldCheck className="h-3.5 w-3.5" />
            </span>
            Secure Role-Based Access
            <TrendingUp className="h-3.5 w-3.5 text-white/50" />
          </div>
        </motion.div>

        <p className="relative text-xs text-white/55">© {new Date().getFullYear()} SMIT BOOTCAMP · Learn · Build · Innovate</p>
      </aside>

      {/* ── Right: authentication ────────────────────────────────────── */}
      <main className="relative flex min-h-dvh flex-col">
        {/* Mobile brand header */}
        <header className="relative overflow-hidden px-5 pb-16 pt-5 text-white lg:hidden"
          style={{ background: `linear-gradient(150deg, ${C.deep}, ${C.primary})` }}>
          <div className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full opacity-20 blur-2xl" style={{ background: C.mint }} aria-hidden="true" />
          <div className="relative flex items-center justify-between">
            <Link href="/" className="flex items-center gap-2.5" aria-label="SMIT BOOTCAMP home">
              <LogoMark className="h-9 w-9" />
              <span className="leading-tight">
                <span className="block font-display text-[15px] font-extrabold">SMIT BOOTCAMP</span>
                <span className="block text-[9px] font-semibold uppercase tracking-[0.2em] text-white/70">Learn · Build · Innovate</span>
              </span>
            </Link>
            <Link href="/" className="inline-flex min-h-9 items-center gap-1 rounded-full border border-white/25 bg-white/10 px-3 text-xs font-semibold">
              <ArrowLeft className="h-3 w-3" /> Home
            </Link>
          </div>
          <h1 className="relative mt-7 font-display text-[1.7rem] font-extrabold leading-tight">
            Learn. Build. <span style={{ color: C.gold }}>Innovate.</span>
          </h1>
        </header>

        <div className="flex flex-1 items-start justify-center px-4 pb-8 sm:px-8 lg:items-center lg:py-12">
          <div className="-mt-10 w-full max-w-[27.5rem] lg:mt-0">
            <div className="mb-5 hidden lg:block">
              <Link href="/" className="inline-flex items-center gap-1.5 text-sm font-medium transition hover:text-[#087F62]" style={{ color: C.secondary }}>
                <ArrowLeft className="h-4 w-4" /> Back to Website
              </Link>
            </div>

            <motion.div
              className="relative overflow-hidden rounded-[1.75rem] border bg-white p-6 shadow-[0_24px_60px_-24px_rgba(6,78,59,0.25)] sm:p-8"
              style={{ borderColor: C.border }}
              initial={reduce ? false : { opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
              <span className="pointer-events-none absolute inset-x-0 top-0 h-1" style={{ background: `linear-gradient(90deg, ${C.primary}, ${C.gold})` }} aria-hidden="true" />

              <p className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-[0.14em]"
                style={{ background: C.mint, color: C.deep }}>
                <Icon className="h-3 w-3" /> {copy.badge}
              </p>
              <h2 className="mt-4 font-display text-[1.75rem] font-extrabold tracking-tight">{copy.heading}</h2>
              <p className="mt-1.5 text-sm leading-relaxed" style={{ color: C.secondary }}>{copy.description}</p>

              <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
                {/* Segmented portal control */}
                <div className="relative grid grid-cols-2 rounded-full border p-1" style={{ borderColor: C.border, background: "#EDF6F0" }}
                  role="tablist" aria-label="Choose sign-in portal" onKeyDown={onTabKeyDown}>
                  {(["staff", "student"] as Portal[]).map((tab, i) => {
                    const active = portal === tab;
                    const TabIcon = tab === "staff" ? Briefcase : GraduationCap;
                    return (
                      <button key={tab} type="button" role="tab" aria-selected={active} tabIndex={active ? 0 : -1}
                        ref={(el) => { tabRefs.current[i] = el; }}
                        onClick={() => switchPortal(tab)}
                        className="relative flex h-11 items-center justify-center gap-2 rounded-full text-sm font-semibold outline-none transition focus-visible:ring-4 focus-visible:ring-[#087F62]/25"
                        style={{ color: active ? "#fff" : C.secondary }}>
                        {active && (
                          <motion.span layoutId="portal-pill" className="absolute inset-0 rounded-full shadow-md"
                            style={{ background: `linear-gradient(135deg, ${C.primary}, ${C.forest})` }}
                            transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 420, damping: 34 }} />
                        )}
                        <TabIcon className="relative h-3.5 w-3.5" />
                        <span className="relative">{tab === "staff" ? "Staff" : "Student"}</span>
                      </button>
                    );
                  })}
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-semibold" htmlFor="email">Email Address</label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#718078]" />
                    <input id="email" className={inputCls(fieldError.email)} style={{ color: C.text }}
                      type="email" autoComplete="email" inputMode="email" disabled={loading}
                      placeholder="Enter your registered email address" required value={email}
                      onChange={(e) => { setEmail(e.target.value); if (error) setError(""); if (fieldError.email) setFieldError((f) => ({ ...f, email: undefined })); }}
                      aria-invalid={!!fieldError.email} aria-describedby={fieldError.email ? "email-error" : "email-helper"} />
                  </div>
                  {fieldError.email
                    ? <p id="email-error" role="alert" className="mt-1.5 text-xs font-medium" style={{ color: C.error }}>{fieldError.email}</p>
                    : <p id="email-helper" className="mt-1.5 text-xs" style={{ color: C.secondary }}>{copy.emailHelper}</p>}
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <label className="text-sm font-semibold" htmlFor="password">Password</label>
                    <Link href="/forgot-password" className="text-xs font-semibold hover:underline" style={{ color: C.primary }}>Forgot Password?</Link>
                  </div>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#718078]" />
                    <input id="password" className={`${inputCls(fieldError.password)} pr-12`} style={{ color: C.text }}
                      type={show ? "text" : "password"} autoComplete="current-password" disabled={loading}
                      placeholder="Enter your password" required value={password}
                      onChange={(e) => { setPassword(e.target.value); if (error) setError(""); if (fieldError.password) setFieldError((f) => ({ ...f, password: undefined })); }}
                      aria-invalid={!!fieldError.password} aria-describedby={fieldError.password ? "password-error" : undefined} />
                    <button type="button" disabled={loading}
                      className="absolute right-1.5 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-xl transition hover:bg-[#EDF6F0] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#087F62]/25"
                      style={{ color: C.secondary }}
                      onClick={() => setShow((v) => !v)} aria-label={show ? "Hide password" : "Show password"} aria-pressed={show}>
                      {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  {fieldError.password && <p id="password-error" role="alert" className="mt-1.5 text-xs font-medium" style={{ color: C.error }}>{fieldError.password}</p>}
                </div>

                {portal === "staff" && (!showMfa ? (
                  <button type="button" onClick={() => setShowMfa(true)}
                    className="inline-flex min-h-9 items-center gap-1.5 text-xs font-semibold transition hover:text-[#087F62]" style={{ color: C.secondary }}>
                    <KeyRound className="h-3.5 w-3.5" /> Sign in with an authenticator code (HR)
                  </button>
                ) : (
                  <motion.div initial={reduce ? false : { opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }}>
                    <label className="mb-1.5 block text-sm font-semibold" htmlFor="mfa">Authenticator Code</label>
                    <div className="relative">
                      <KeyRound className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#718078]" />
                      <input id="mfa" className={`${inputCls()} tracking-[0.35em] tabular-nums`} style={{ color: C.text }}
                        inputMode="numeric" autoComplete="one-time-code" disabled={loading}
                        maxLength={6} value={mfa} onChange={(e) => setMfa(e.target.value.replace(/\D/g, ""))}
                        placeholder="Enter your 6-digit verification code" autoFocus />
                    </div>
                  </motion.div>
                ))}

                {error && (
                  <motion.div role="alert" initial={reduce ? false : { opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }}
                    className="flex items-start gap-2.5 rounded-2xl border px-4 py-3 text-sm"
                    style={{ borderColor: "rgba(201,76,76,0.3)", background: "rgba(201,76,76,0.07)", color: "#9c3535" }}>
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> <span>{error}</span>
                  </motion.div>
                )}

                <button type="submit" disabled={loading}
                  className="flex h-[52px] w-full items-center justify-center gap-2 rounded-2xl text-[15px] font-semibold text-white shadow-[0_14px_30px_-12px_rgba(8,127,98,0.55)] transition hover:brightness-110 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#087F62]/30 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 disabled:shadow-none"
                  style={{ background: `linear-gradient(135deg, ${C.primary}, ${C.forest})` }}>
                  {loading
                    ? <><Loader2 className="h-4 w-4 animate-spin" /> Signing in…</>
                    : <>{copy.button} <ArrowRight className="h-4 w-4" /></>}
                </button>
              </form>

              <div className="mt-6 flex items-start gap-2.5 rounded-2xl px-4 py-3 text-xs leading-relaxed"
                style={{ background: "#EDF6F0", color: C.secondary }}>
                <LifeBuoy className="mt-0.5 h-4 w-4 shrink-0" style={{ color: C.primary }} />
                <span>{copy.assistance}</span>
              </div>
            </motion.div>

            <p className="mt-5 text-center text-sm" style={{ color: C.secondary }}>
              Want to join a bootcamp? <Link href="/apply" className="font-semibold hover:underline" style={{ color: C.primary }}>Apply here</Link>
            </p>
          </div>
        </div>

        <footer className="border-t px-5 py-4" style={{ borderColor: C.border }}>
          <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-center gap-x-5 gap-y-1.5 text-xs" style={{ color: C.secondary }}>
            <span className="font-semibold" style={{ color: C.text }}>SMIT BOOTCAMP</span>
            <span>Learn · Build · Innovate</span>
            <Link href="/" className="hover:underline">Back to Website</Link>
            <Link href="/contact" className="hover:underline">Help and Support</Link>
            <Link href="/privacy" className="hover:underline">Privacy Policy</Link>
            <Link href="/terms" className="hover:underline">Terms of Use</Link>
            <span>© {new Date().getFullYear()}</span>
          </div>
        </footer>
      </main>
    </div>
  );
}

export default function PortalLogin({ portal: initialPortal }: { portal?: Portal }) {
  return (
    <Suspense fallback={null}>
      <PortalLoginInner initialPortal={initialPortal} />
    </Suspense>
  );
}
