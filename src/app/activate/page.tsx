"use client";
import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { motion } from "framer-motion";
import { ShieldCheck, MailCheck, KeyRound, Loader2, CheckCircle2, AlertCircle, ArrowRight, RefreshCw, Eye, EyeOff, Lock } from "@/components/icons";
import { useToast } from "@/components/ui/Toast";

function Inner() {
  const sp = useSearchParams();
  const vid = sp.get("vid") || "";
  const token = sp.get("token") || "";

  if (token) return <SetPassword token={token} />;
  if (vid) return <VerifyOtp vid={vid} />;
  return (
    <div className="mx-auto w-full max-w-md rounded-3xl border border-border bg-card p-7 text-center shadow-[var(--shadow-card)]">
      <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-light-blue text-royal"><ShieldCheck className="h-7 w-7" /></span>
      <h1 className="mt-4 font-display text-2xl font-extrabold text-primary">Activate your account</h1>
      <p className="mt-2 text-sm text-muted">Open the verification email sent by HR, or paste the activation link from that email.</p>
      <Link href="/login" className="btn btn-secondary mt-5">Back to sign in</Link>
    </div>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F7F7F1] px-4 py-10 sm:px-6">
      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
        className="grid w-full max-w-4xl overflow-hidden rounded-[2rem] border border-[#E4EAE5] bg-white shadow-[0_36px_90px_-36px_rgba(7,84,67,0.45)] lg:grid-cols-[0.92fr_1.08fr]">
        <aside className="relative overflow-hidden bg-gradient-to-br from-[#075443] via-[#087A60] to-[#126B50] px-7 py-8 text-white sm:px-9 lg:py-12">
          <div className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full border border-white/15" aria-hidden="true" />
          <div className="pointer-events-none absolute -right-8 -top-8 h-40 w-40 rounded-full border border-[#F2D58A]/30" aria-hidden="true" />
          <div className="pointer-events-none absolute -bottom-24 -left-16 h-64 w-64 rounded-full bg-[#DDEFE7]/15 blur-3xl" aria-hidden="true" />
          <div className="relative">
            <Link href="/" className="inline-flex items-center gap-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/12 font-display text-lg font-black ring-1 ring-white/25">S</span>
              <span>
                <span className="block font-display text-lg font-extrabold leading-none tracking-tight">SMIT <span className="text-[#F2D58A]">BOOTCAMP</span></span>
                <span className="mt-1 block text-[10px] font-bold uppercase tracking-[0.28em] text-white/70">Learn · Build · Innovate</span>
              </span>
            </Link>
            <h2 className="mt-10 hidden font-display text-[2rem] font-extrabold leading-[1.12] tracking-tight lg:block">
              Your learning journey<br />starts <span className="text-[#F2D58A]">here.</span>
            </h2>
            <p className="mt-3 hidden max-w-xs text-sm leading-relaxed text-white/78 lg:block">
              One secure account for your bootcamp, attendance, projects and certificates.
            </p>
            <ul className="mt-8 hidden space-y-3 text-sm text-white/85 lg:block">
              {["Personal attendance QR", "Assignments and projects", "Verifiable certificates"].map((t) => (
                <li key={t} className="flex items-center gap-2.5"><CheckCircle2 className="h-4 w-4 shrink-0 text-[#F2D58A]" />{t}</li>
              ))}
            </ul>
          </div>
        </aside>
        <div className="px-6 py-8 sm:px-10 sm:py-10">{children}</div>
      </motion.div>
    </div>
  );
}

function VerifyOtp({ vid }: { vid: string }) {
  const [otp, setOtp] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState<{ verified: boolean; emailSent: boolean; message: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [resendIn, setResendIn] = useState(0);
  const toast = useToast();
  const router = useRouter();

  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setInterval(() => setResendIn((v) => Math.max(0, v - 1)), 1000);
    return () => clearInterval(t);
  }, [resendIn]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(""); setBusy(true);
    try {
      const res = await fetch("/api/auth/verify-otp", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ vid, otp }) });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Verification failed");
      if (json.data?.activationPath) { router.replace(json.data.activationPath); return; }
      setDone({ verified: true, emailSent: !!json.data?.emailSent, message: json.data?.message || "Email verified." });
    } catch (err: any) { setError(err.message); }
    setBusy(false);
  };

  const resend = async () => {
    setError("");
    try {
      const res = await fetch("/api/auth/resend-otp", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ vid }) });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not resend the code");
      toast.success("A new 6-digit code was sent to your email.");
      setResendIn(60);
    } catch (err: any) { setError(err.message); }
  };

  return (
    <Shell>
      <div className="">
        {done ? (
          <div className="text-center">
            <span className={`mx-auto flex h-14 w-14 items-center justify-center rounded-2xl ${done.emailSent ? "bg-[#16A36A]/12 text-[#16A36A]" : "bg-[#F5C45E]/18 text-[#96600F]"}`}>
              {done.emailSent ? <CheckCircle2 className="h-7 w-7" /> : <AlertCircle className="h-7 w-7" />}
            </span>
            <h1 className="mt-4 font-display text-2xl font-extrabold text-primary">Email verified</h1>
            <p className="mt-2 text-sm text-muted">{done.message}</p>
            {!done.emailSent && (
              <button onClick={resend} disabled={resendIn > 0} className="btn btn-secondary btn-sm mt-4">
                <RefreshCw className="h-3.5 w-3.5" /> {resendIn > 0 ? `Resend in ${resendIn}s` : "Resend verification code"}
              </button>
            )}
            <div className="mt-5">
              <Link href="/login" className="btn btn-primary w-full">Go to sign in <ArrowRight className="h-4 w-4" /></Link>
            </div>
          </div>
        ) : (
          <form onSubmit={submit}>
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-light-blue text-royal"><MailCheck className="h-6 w-6" /></span>
            <h1 className="mt-4 font-display text-2xl font-extrabold text-primary">Enter your verification code</h1>
            <p className="mt-1.5 text-sm leading-relaxed text-muted">We sent a 6-digit code to the email address HR registered for you. The code expires in 10 minutes.</p>
            <label className="label mt-5" htmlFor="otp">6-digit code</label>
            <input
              id="otp" className="input text-center font-mono text-2xl font-extrabold tracking-[0.5em]" inputMode="numeric" autoComplete="one-time-code" maxLength={6}
              placeholder="••••••" value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))} required
            />
            {error && <p role="alert" className="mt-3 flex items-start gap-2 rounded-xl bg-[#DC4545]/10 px-3 py-2 text-sm text-[#B42323]"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />{error}</p>}
            <button type="submit" className="btn btn-primary mt-5 w-full" disabled={busy || otp.length !== 6}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />} {busy ? "Verifying…" : "Verify email"}
            </button>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
              <button type="button" onClick={resend} disabled={resendIn > 0} className="inline-flex items-center gap-1.5 font-semibold text-royal hover:underline disabled:opacity-50">
                <RefreshCw className="h-3.5 w-3.5" /> {resendIn > 0 ? `Resend code in ${resendIn}s` : "Resend code"}
              </button>
              <Link href="/login" className="hover:underline">Back to sign in</Link>
            </div>
          </form>
        )}
      </div>
    </Shell>
  );
}

function SetPassword({ token }: { token: string }) {
  const [state, setState] = useState<{ loading: boolean; valid: boolean; name?: string; email?: string; role?: string }>({ loading: true, valid: false });
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  useEffect(() => {
    fetch(`/api/auth/activate?token=${encodeURIComponent(token)}`)
      .then((r) => r.json())
      .then((j) => setState({ loading: false, valid: !!j.data?.valid, name: j.data?.name, email: j.data?.email, role: j.data?.role }))
      .catch(() => setState({ loading: false, valid: false }));
  }, [token]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setError("");
    if (password.length < 6) { setError("Password must be at least 6 characters."); return; }
    if (password !== confirm) { setError("Passwords do not match."); return; }
    setBusy(true);
    try {
      const res = await fetch("/api/auth/activate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token, password, confirmPassword: confirm }) });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Activation failed");
      setDone(true);
    } catch (err: any) { setError(err.message); }
    setBusy(false);
  };


  if (state.loading) return <Shell><div className="rounded-3xl border border-border bg-card p-7"><div className="skeleton mx-auto h-12 w-12" /><div className="skeleton mx-auto mt-4 h-7 w-48" /><div className="skeleton mt-3 h-4 w-full" /><div className="skeleton mt-2 h-4 w-2/3 mx-auto" /></div></Shell>;

  if (!state.valid) {
    return (
      <Shell>
        <div className="py-6 text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#DC4545]/12 text-[#DC4545]"><AlertCircle className="h-7 w-7" /></span>
          <h1 className="mt-4 font-display text-2xl font-extrabold text-primary">Link not valid</h1>
          <p className="mt-2 text-sm text-muted">This activation link is invalid, expired or already used. Ask your HR administrator to send a new invitation.</p>
          <Link href="/login" className="btn btn-secondary mt-5">Back to sign in</Link>
        </div>
      </Shell>
    );
  }

  if (done) {
    return (
      <Shell>
        <div className="py-6 text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#16A36A]/12 text-[#16A36A]"><CheckCircle2 className="h-7 w-7" /></span>
          <h1 className="mt-4 font-display text-2xl font-extrabold text-primary">Account activated</h1>
          <p className="mt-2 text-sm text-muted">Your password is set and your account is active. You can sign in now.</p>
          <Link href="/login" className="btn btn-primary mt-5 w-full">Sign in <ArrowRight className="h-4 w-4" /></Link>
        </div>
      </Shell>
    );
  }

  const matched = confirm.length > 0 && password === confirm;
  const mismatch = confirm.length > 0 && password !== confirm;
  return (
    <Shell>
      <form onSubmit={submit} noValidate>
        <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#EDF6F0] text-[#087A60] ring-1 ring-[#DDEFE7]"><KeyRound className="h-7 w-7" /></span>
        <p className="mt-6 text-[11px] font-extrabold uppercase tracking-[0.24em] text-[#087A60]">Account activation</p>
        <h1 className="mt-2 font-display text-[2rem] font-extrabold leading-tight tracking-tight text-[#26342F]">Create your password</h1>
        <p className="mt-2.5 text-[15px] leading-relaxed text-[#74817B]">
          {state.name ? <>Welcome, <strong className="font-bold text-[#26342F]">{state.name}</strong>. </> : null}
          Choose a password for your <span className="font-semibold capitalize text-[#075443]">{state.role}</span> account
          {state.email ? <> (<span className="font-medium text-[#26342F]">{state.email}</span>)</> : null}.
        </p>
        <div className="mt-7 space-y-5">
          <div>
            <label className="label" htmlFor="new-password">New password</label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#74817B]" />
              <input id="new-password" className="input h-[3.25rem] rounded-2xl pl-11 pr-12 text-[15px]" type={show ? "text" : "password"} autoComplete="new-password" required minLength={6}
                placeholder="Create a new password" value={password} onChange={(e) => setPassword(e.target.value)} />
              <button type="button" onClick={() => setShow((v) => !v)} aria-label={show ? "Hide password" : "Show password"}
                className="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-xl text-[#74817B] transition hover:bg-[#EDF6F0] hover:text-[#075443]">
                {show ? <EyeOff className="h-4.5 w-4.5" /> : <Eye className="h-4.5 w-4.5" />}
              </button>
            </div>
            <p className="mt-1.5 text-xs text-[#74817B]">At least 6 characters.</p>
          </div>
          <div>
            <label className="label" htmlFor="confirm-password">Confirm password</label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#74817B]" />
              <input id="confirm-password" className="input h-[3.25rem] rounded-2xl pl-11 pr-12 text-[15px]" type={showConfirm ? "text" : "password"} autoComplete="new-password" required
                placeholder="Re-enter your password" value={confirm} onChange={(e) => setConfirm(e.target.value)} aria-invalid={mismatch || undefined} />
              <button type="button" onClick={() => setShowConfirm((v) => !v)} aria-label={showConfirm ? "Hide password" : "Show password"}
                className="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-xl text-[#74817B] transition hover:bg-[#EDF6F0] hover:text-[#075443]">
                {showConfirm ? <EyeOff className="h-4.5 w-4.5" /> : <Eye className="h-4.5 w-4.5" />}
              </button>
            </div>
            {matched && <p className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#087A60]"><CheckCircle2 className="h-3.5 w-3.5" /> Passwords match.</p>}
            {mismatch && <p className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#B42323]"><AlertCircle className="h-3.5 w-3.5" /> Passwords do not match yet.</p>}
          </div>
        </div>
        {error && <p role="alert" className="mt-5 flex items-start gap-2 rounded-2xl bg-[#DC4545]/10 px-4 py-3 text-sm font-medium text-[#B42323]"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />{error}</p>}
        <button type="submit" className="btn btn-primary mt-7 h-[3.25rem] w-full rounded-2xl text-[15px] font-bold shadow-[0_16px_34px_-14px_rgba(8,122,96,0.65)]" disabled={busy || password.length < 6 || mismatch}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />} {busy ? "Activating…" : "Activate my account"}
        </button>
        <p className="mt-5 text-center text-xs leading-relaxed text-[#74817B]">
          Already activated? <Link href="/login" className="font-bold text-[#087A60] hover:underline">Sign in</Link>
        </p>
      </form>
    </Shell>
  );
}

export default function ActivatePage() {
  return (
    <Suspense fallback={<div className="hero-glow flex min-h-screen items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-royal" /></div>}>
      <Inner />
    </Suspense>
  );
}
