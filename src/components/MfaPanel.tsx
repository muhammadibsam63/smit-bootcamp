"use client";
import { useCallback, useEffect, useState } from "react";
import { ShieldCheck, Loader2, CheckCircle2, AlertCircle, Smartphone } from "@/components/icons";

/** Enable/disable authenticator-app MFA using /api/auth/mfa. */
export function MfaPanel() {
  const [status, setStatus] = useState<{ enabled: boolean; pendingSetup: boolean } | null>(null);
  const [setup, setSetup] = useState<{ secret: string; uri: string; qr: string } | null>(null);
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/mfa", { credentials: "include" });
      const json = await res.json();
      if (res.ok) setStatus(json.data);
    } catch { /* ignore */ }
  }, []);
  useEffect(() => { load(); }, [load]);

  const begin = async () => {
    setBusy(true); setMsg(null);
    try {
      const res = await fetch("/api/auth/mfa", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify({ action: "setup" }) });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not start MFA setup");
      const QRCode = (await import("qrcode")).default;
      const qr = await QRCode.toDataURL(json.data.uri, { width: 220, margin: 2, color: { dark: "#075B49", light: "#ffffff" } });
      setSetup({ secret: json.data.secret, uri: json.data.uri, qr });
    } catch (e: any) { setMsg({ type: "err", text: e.message }); }
    setBusy(false);
  };

  const enable = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setMsg(null);
    try {
      const res = await fetch("/api/auth/mfa", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify({ action: "enable", token }) });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not enable MFA");
      setMsg({ type: "ok", text: "MFA is now enabled. Future sign-ins need a 6-digit authenticator code." });
      setSetup(null); setToken("");
      await load();
    } catch (e: any) { setMsg({ type: "err", text: e.message }); }
    setBusy(false);
  };

  const disable = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setMsg(null);
    try {
      const res = await fetch("/api/auth/mfa", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify({ action: "disable", token }) });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not disable MFA");
      setMsg({ type: "ok", text: "MFA was disabled." });
      setToken("");
      await load();
    } catch (e: any) { setMsg({ type: "err", text: e.message }); }
    setBusy(false);
  };

  return (
    <div className="card p-5 sm:p-6">
      <div className="flex items-center gap-2.5">
        <span className="icon-tile h-10 w-10 rounded-xl"><Smartphone className="h-5 w-5" /></span>
        <div>
          <h3 className="font-display text-[16px] font-bold text-primary">Two-factor authentication (MFA)</h3>
          <p className="text-xs text-muted">Protect your account with an authenticator app (Google Authenticator, Authy, 1Password…).</p>
        </div>
      </div>

      {!status ? <div className="skeleton mt-4 h-16" /> : status.enabled ? (
        <form onSubmit={disable} className="mt-4 space-y-3">
          <p className="inline-flex items-center gap-1.5 rounded-full bg-[#16A36A]/12 px-3 py-1 text-xs font-bold text-[#16A36A]"><CheckCircle2 className="h-3.5 w-3.5" /> MFA is enabled</p>
          <p className="text-xs leading-relaxed text-muted">To turn MFA off, enter a current code from your authenticator app.</p>
          <div className="flex gap-2">
            <input className="input max-w-[10rem] font-mono tracking-[0.3em]" inputMode="numeric" maxLength={6} placeholder="Enter the 6-digit code" value={token} onChange={(e) => setToken(e.target.value.replace(/\D/g, "").slice(0, 6))} aria-label="Authenticator code" />
            <button className="btn btn-secondary btn-sm" disabled={busy || token.length !== 6}>{busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null} Disable MFA</button>
          </div>
        </form>
      ) : setup ? (
        <form onSubmit={enable} className="mt-4 space-y-3">
          <div className="flex flex-col items-center gap-2 rounded-2xl border border-border bg-bg/40 p-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={setup.qr} alt="MFA setup QR code" className="h-44 w-44 rounded-xl bg-white p-2 shadow" />
            <p className="text-center text-xs text-muted">Scan with your authenticator app, or enter this secret manually:</p>
            <code className="rounded-lg bg-light-blue px-2.5 py-1 text-xs font-bold tracking-wider text-royal-dark">{setup.secret}</code>
          </div>
          <div className="flex gap-2">
            <input className="input max-w-[10rem] font-mono tracking-[0.3em]" inputMode="numeric" maxLength={6} placeholder="Enter the 6-digit code" value={token} onChange={(e) => setToken(e.target.value.replace(/\D/g, "").slice(0, 6))} aria-label="Authenticator code" required />
            <button className="btn btn-primary btn-sm" disabled={busy || token.length !== 6}>{busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ShieldCheck className="h-3.5 w-3.5" />} Verify &amp; enable</button>
          </div>
        </form>
      ) : (
        <div className="mt-4">
          <p className="text-xs leading-relaxed text-muted">MFA is currently off. We strongly recommend enabling it for HR and Staff accounts.</p>
          <button onClick={begin} disabled={busy} className="btn btn-primary btn-sm mt-3">{busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ShieldCheck className="h-3.5 w-3.5" />} Set up MFA</button>
        </div>
      )}

      {msg && (
        <p role={msg.type === "err" ? "alert" : "status"} className={`mt-3 flex items-start gap-2 rounded-xl px-3 py-2 text-xs ${msg.type === "ok" ? "bg-[#16A36A]/10 text-[#16A36A]" : "bg-[#DC4545]/10 text-[#B42323]"}`}>
          {msg.type === "ok" ? <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" /> : <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />} {msg.text}
        </p>
      )}
    </div>
  );
}
