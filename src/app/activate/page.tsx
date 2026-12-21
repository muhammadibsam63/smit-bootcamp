"use client";
import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { motion } from "framer-motion";
import { ShieldCheck, MailCheck, KeyRound, Loader2, CheckCircle2, AlertCircle, ArrowRight, RefreshCw } from "lucide-react";
import { useToast } from "@/components/ui/Toast";
import { LogoMark } from "@/components/Logo";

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
    <div className="hero-glow flex min-h-screen items-center justify-center px-4 py-12">
      <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }} className="w-full max-w-md">
        <Link href="/" className="mb-6 flex items-center justify-center gap-2.5" aria-label="SMIT BOOTCAMP home">
          <LogoMark className="h-10 w-10" />
          <span className="text-left leading-tight">
            <span className="block font-display text-lg font-extrabold tracking-tight text-primary">SMIT BOOTCAMP</span>
            <span className="block text-[9.5px] font-semibold uppercase tracking-[0.2em] text-muted">Learn · Build · Innovate</span>
          </span>
        </Link>
        {children}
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
      <div className="rounded-3xl border border-border bg-card p-7 shadow-[var(--shadow-card)]">
        {done ? (
          <div className="text-center">
            <span className={`mx-auto flex h-14 w-14 items-center justify-center rounded-2xl ${done.emailSent ? "bg-[#16A36A]/12 text-[#16A36A]" : "bg-[#F2BE55]/18 text-[#a8701f]"}`}>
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
            {error && <p role="alert" className="mt-3 flex items-start gap-2 rounded-xl bg-[#c94747]/10 px-3 py-2 text-sm text-[#a83a3a]"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />{error}</p>}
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

  useEffect(() => {
    fetch(`/api/auth/activate?token=${encodeURIComponent(token)}`)
      .then((r) => r.json())
      .then((j) => setState({ loading: false, valid: !!j.data?.valid, name: j.data?.name, email: j.data?.email, role: j.data?.role }))
      .catch(() => setState({ loading: false, valid: false }));
  }, [token]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setError("");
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

  const checks = [
    { label: "At least 12 characters", ok: password.length >= 12 },
    { label: "Includes a letter", ok: /[a-zA-Z]/.test(password) },
    { label: "Includes a number", ok: /[0-9]/.test(password) },
    { label: "Not a common password", ok: password.length >= 12 && !password.toLowerCase().includes("password") && !/^1234567890/.test(password) },
  ];

  if (state.loading) return <Shell><div className="rounded-3xl border border-border bg-card p-7"><div className="skeleton mx-auto h-12 w-12" /><div className="skeleton mx-auto mt-4 h-7 w-48" /><div className="skeleton mt-3 h-4 w-full" /><div className="skeleton mt-2 h-4 w-2/3 mx-auto" /></div></Shell>;

  if (!state.valid) {
    return (
      <Shell>
        <div className="rounded-3xl border border-border bg-card p-7 text-center shadow-[var(--shadow-card)]">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#c94747]/12 text-[#c94747]"><AlertCircle className="h-7 w-7" /></span>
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
        <div className="rounded-3xl border border-border bg-card p-7 text-center shadow-[var(--shadow-card)]">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#16A36A]/12 text-[#16A36A]"><CheckCircle2 className="h-7 w-7" /></span>
          <h1 className="mt-4 font-display text-2xl font-extrabold text-primary">Account activated</h1>
          <p className="mt-2 text-sm text-muted">Your password is set and your account is active. You can sign in now.</p>
          <Link href="/login" className="btn btn-primary mt-5 w-full">Sign in <ArrowRight className="h-4 w-4" /></Link>
        </div>
      </Shell>
    );
  }

  return (
    <Shell>
      <form onSubmit={submit} className="rounded-3xl border border-border bg-card p-7 shadow-[var(--shadow-card)]">
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-light-blue text-royal"><KeyRound className="h-6 w-6" /></span>
        <h1 className="mt-4 font-display text-2xl font-extrabold text-primary">Create your password</h1>
        <p className="mt-1.5 text-sm leading-relaxed text-muted">
          {state.name ? <>Welcome, <strong className="text-primary">{state.name}</strong>. </> : null}
          Set a strong password for your <span className="font-semibold capitalize text-primary">{state.role}</span> account ({state.email}).
        </p>
        <div className="mt-5 space-y-4">
          <div>
            <label className="label" htmlFor="new-password">New password</label>
            <input id="new-password" className="input" type="password" autoComplete="new-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="confirm-password">Confirm password</label>
            <input id="confirm-password" className="input" type="password" autoComplete="new-password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          </div>
        </div>
        <ul className="mt-4 grid gap-1.5 rounded-2xl bg-light-blue/50 p-3.5 text-xs">
          {checks.map((c) => (
            <li key={c.label} className={`flex items-center gap-2 ${c.ok ? "text-[#16A36A]" : "text-muted"}`}>
              {c.ok ? <CheckCircle2 className="h-3.5 w-3.5" /> : <span className="h-3.5 w-3.5 rounded-full border border-border" />} {c.label}
            </li>
          ))}
        </ul>
        {error && <p role="alert" className="mt-4 flex items-start gap-2 rounded-xl bg-[#c94747]/10 px-3 py-2 text-sm text-[#a83a3a]"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />{error}</p>}
        <button type="submit" className="btn btn-primary mt-5 w-full" disabled={busy}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />} {busy ? "Activating…" : "Activate my account"}
        </button>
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
