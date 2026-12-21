"use client";
import { useEffect, useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { Eye, EyeOff, Mail, Lock, ShieldCheck, ArrowLeft, AlertCircle, KeyRound, Loader2, ArrowRight, GraduationCap, Briefcase } from "@/components/icons";
import { useAuth } from "@/components/AuthContext";
import { LogoMark } from "@/components/Logo";
import { ROLE_HOME, resolvePortalTab, type Portal } from "@/lib/portal";

const COPY = {
  student: {
    title: "Sign in",
    subtitle: "Use your account email and password to continue.",
    emailLabel: "Student Email Address",
    emailPlaceholder: "Enter your registered student email",
    chip: "Student Portal",
    icon: GraduationCap,
  },
  staff: {
    title: "Sign in",
    subtitle: "Use your account email and password to continue.",
    emailLabel: "Work Email Address",
    emailPlaceholder: "Enter your registered work email",
    chip: "HR · Mentor · Staff",
    icon: Briefcase,
  },
} as const;

function PortalLoginInner({ initialPortal }: { initialPortal?: Portal }) {
  const searchParams0 = useSearchParams();
  const [portal, setPortal] = useState<Portal>(() => resolvePortalTab(searchParams0.get("portal"), initialPortal ?? "staff"));
  const copy = COPY[portal];
  const router = useRouter();
  const rawNext = searchParams0.get("next");
  const next = rawNext && /^\/(hr|staff|mentor|student)(\/|$)/.test(rawNext) ? rawNext : null;
  const { refresh, user, loading: authLoading } = useAuth();
  const reduce = useReducedMotion();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [mfa, setMfa] = useState("");
  const [showMfa, setShowMfa] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const switchPortal = (nextPortal: Portal) => {
    if (nextPortal === portal) return;
    setPortal(nextPortal);
    setError(""); setMfa(""); setShowMfa(false);
  };

  useEffect(() => {
    if (!authLoading && user?.role) router.replace(next || ROLE_HOME[user.role as keyof typeof ROLE_HOME] || "/student");
  }, [authLoading, user, router, next]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setLoading(true); setError("");
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include",
        body: JSON.stringify({ email: email.trim(), password, portal, mfaToken: mfa || undefined }),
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
      router.replace(next || ROLE_HOME[json.data?.role as keyof typeof ROLE_HOME] || "/student");
    } catch {
      setError("Network error. Please try again.");
      setLoading(false);
    }
  };

  const Icon = copy.icon;
  return (
    <div className="grid min-h-screen bg-bg lg:grid-cols-[1.02fr_0.98fr]">
      <aside className="dash-hero relative hidden overflow-hidden p-10 text-white lg:flex lg:flex-col lg:justify-between xl:p-14">
        <div className="pointer-events-none absolute inset-0 bg-dots opacity-25" aria-hidden="true" />
        <Link href="/" className="relative flex w-fit items-center gap-3" aria-label="SMIT BOOTCAMP home">
          <LogoMark className="h-11 w-11 shadow-xl" />
          <span className="leading-tight">
            <span className="block font-display text-[17px] font-extrabold tracking-tight">SMIT BOOTCAMP</span>
            <span className="block text-[10px] font-semibold uppercase tracking-[0.22em] text-white/70">Learn · Build · Innovate</span>
          </span>
        </Link>
        <div className="relative">
          <span className="dash-chip"><Icon className="h-3.5 w-3.5" /> {copy.chip}</span>
          <h1 className="mt-5 font-display text-5xl font-extrabold leading-[1.05] tracking-[-0.03em]">
            Learn. Build. <span className="text-[#F5C45E]">Innovate.</span>
          </h1>
          <p className="mt-5 max-w-md text-[15.5px] leading-relaxed text-white/85">{copy.subtitle}</p>
          <div className="mt-8 flex items-center gap-3 text-sm text-white/85">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/15"><ShieldCheck className="h-4 w-4" /></span>
            Secure role-based access, verified on the server.
          </div>
        </div>
        <p className="relative text-xs text-white/60">© {new Date().getFullYear()} SMIT BOOTCAMP. All rights reserved.</p>
      </aside>

      <main className="relative flex min-h-screen flex-col">
        <div className="dash-hero relative overflow-hidden px-5 pb-14 pt-5 text-white lg:hidden">
          <div className="relative flex items-center justify-between">
            <Link href="/" className="flex items-center gap-2.5" aria-label="SMIT BOOTCAMP home">
              <LogoMark className="h-9 w-9" />
              <span className="font-display text-[15px] font-extrabold">SMIT BOOTCAMP</span>
            </Link>
            <Link href="/" className="inline-flex items-center gap-1 rounded-full border border-white/25 bg-white/10 px-2.5 py-1 text-[11px] font-semibold">
              <ArrowLeft className="h-3 w-3" /> Home
            </Link>
          </div>
          <h1 className="relative mt-6 font-display text-[1.85rem] font-extrabold">{copy.title}</h1>
          <p className="relative mt-1 text-[13px] text-white/85">{copy.subtitle}</p>
        </div>

        <div className="flex flex-1 items-start justify-center px-4 pb-10 sm:px-8 lg:items-center">
          <div className="-mt-8 w-full max-w-[26.5rem] lg:mt-0">
            <div className="mb-6 hidden items-center justify-between lg:flex">
              <Link href="/" className="inline-flex items-center gap-1.5 text-sm text-muted transition hover:text-royal-dark">
                <ArrowLeft className="h-4 w-4" /> Back to website
              </Link>
            </div>
            <motion.div className="relative overflow-hidden rounded-[1.75rem] border border-border bg-card p-5 shadow-[var(--shadow-card)] sm:p-8"
              initial={reduce ? false : { opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
              <span className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-royal to-accent" aria-hidden="true" />
              <div className="hidden lg:block">
                <p className="eyebrow-pill"><Icon className="h-3.5 w-3.5" /> {copy.chip}</p>
                <h2 className="mt-4 font-display text-[1.7rem] font-extrabold tracking-tight text-primary">{copy.title}</h2>
                <p className="mt-1 text-sm text-muted">{copy.subtitle}</p>
              </div>
              <form onSubmit={submit} className="mt-1 space-y-4 lg:mt-6" noValidate>
                <div className="grid grid-cols-2 gap-1 rounded-full border border-border bg-[#E7F4ED] p-1" role="tablist" aria-label="Sign in as">
                  {(["staff", "student"] as Portal[]).map((tab) => (
                    <button key={tab} type="button" role="tab" aria-selected={portal === tab}
                      onClick={() => switchPortal(tab)}
                      className={`h-10 rounded-full text-sm font-semibold capitalize transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0B896B] ${portal === tab ? "bg-white text-[#08745B] shadow-sm" : "text-muted hover:text-primary"}`}>
                      {tab === "staff" ? "Staff" : "Student"}
                    </button>
                  ))}
                </div>
                <div>
                  <label className="label" htmlFor="email">{copy.emailLabel}</label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                    <input id="email" className="input h-12 pl-10" type="email" autoComplete="email" inputMode="email"
                      placeholder={copy.emailPlaceholder} required value={email}
                      onChange={(e) => { setEmail(e.target.value); if (error) setError(""); }} aria-invalid={!!error} />
                  </div>
                </div>
                <div>
                  <div className="flex items-center justify-between">
                    <label className="label" htmlFor="password">Password</label>
                    <Link href="/forgot-password" className="mb-1.5 text-xs font-semibold text-royal-dark hover:underline">Forgot password?</Link>
                  </div>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                    <input id="password" className="input h-12 pl-10 pr-12" type={show ? "text" : "password"}
                      autoComplete="current-password" placeholder="Enter your password" required value={password}
                      onChange={(e) => { setPassword(e.target.value); if (error) setError(""); }} aria-invalid={!!error} />
                    <button type="button" className="absolute right-2 top-1/2 -translate-y-1/2 rounded-xl p-2 text-muted transition hover:bg-light-blue hover:text-primary"
                      onClick={() => setShow((v) => !v)} aria-label={show ? "Hide password" : "Show password"} aria-pressed={show}>
                      {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
                {portal === "staff" && (!showMfa ? (
                  <button type="button" onClick={() => setShowMfa(true)} className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted transition hover:text-royal-dark">
                    <KeyRound className="h-3.5 w-3.5" /> Sign in with an authenticator code (HR)
                  </button>
                ) : (
                  <div>
                    <label className="label" htmlFor="mfa">Authenticator code <span className="font-normal text-muted">(6 digits)</span></label>
                    <input id="mfa" className="input h-12 tracking-[0.4em] tabular-nums" inputMode="numeric" autoComplete="one-time-code"
                      maxLength={6} value={mfa} onChange={(e) => setMfa(e.target.value.replace(/\D/g, ""))}
                      placeholder="Enter the 6-digit code" autoFocus />
                  </div>
                ))}
                {error && (
                  <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-[#DC4545]/25 bg-[#DC4545]/8 px-3.5 py-3 text-sm text-[#B42323]">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> <span>{error}</span>
                  </div>
                )}
                <button type="submit" className="btn btn-primary h-12 w-full text-[15px] font-semibold" disabled={loading}>
                  {loading ? <><Loader2 className="h-4 w-4 animate-spin" /> Signing in…</> : <>Sign In <ArrowRight className="h-4 w-4" /></>}
                </button>
              </form>
              <div className="mt-6 rounded-2xl border border-border bg-[#E7F4ED] px-4 py-3 text-xs leading-relaxed text-muted">
                Accounts are created by the HR team only. Need help? Contact your administrator.
              </div>
            </motion.div>
            <p className="mt-5 text-center text-sm text-muted">
              Want to join a bootcamp? <Link href="/apply" className="font-semibold text-royal-dark hover:underline">Apply here</Link>
            </p>
          </div>
        </div>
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
