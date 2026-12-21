"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ShieldCheck, ShieldAlert, Activity, KeyRound, LogIn, LogOut, Users, Mail, Fingerprint, RefreshCw, CheckCircle2, XCircle, AlertTriangle, Smartphone } from "@/components/icons";
import { Badge } from "@/components/ui/Badge";

function fmt(d?: string | null) {
  if (!d) return "—";
  return new Date(d).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

export default function SecurityCenterPage() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [diag, setDiag] = useState<any>(null);
  const [testBusy, setTestBusy] = useState(false);
  const [testResult, setTestResult] = useState<any>(null);

  const loadDiag = useCallback(async () => {
    try {
      const res = await fetch("/api/hr/email-diagnostics", { credentials: "include" });
      const json = await res.json();
      if (res.ok) setDiag(json.data);
    } catch { /* diagnostics are best-effort */ }
  }, []);
  useEffect(() => { loadDiag(); }, [loadDiag]);

  const sendTestEmail = async () => {
    setTestBusy(true); setTestResult(null);
    try {
      const res = await fetch("/api/hr/email-diagnostics", { method: "POST", credentials: "include" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Test failed");
      setDiag(json.data.diagnostics);
      setTestResult(json.data.test);
    } catch (e: any) { setTestResult({ ok: false, error: e.message }); }
    setTestBusy(false);
  };

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const res = await fetch("/api/security/overview", { credentials: "include" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not load security data");
      setData(json.data);
    } catch (e: any) { setError(e.message); }
    setLoading(false);
  }, []);
  useEffect(() => { load(); }, [load]);

  if (loading && !data) return <div className="space-y-4"><div className="skeleton h-28" /><div className="grid gap-4 lg:grid-cols-4">{[1, 2, 3, 4].map((i) => <div key={i} className="skeleton h-28" />)}</div><div className="skeleton h-72" /></div>;

  if (!data) return <div className="space-y-4"><div role="alert" className="rounded-2xl bg-[#DC4545]/10 px-5 py-4 text-sm text-[#B42323]">{error || "Security data unavailable."}</div><button className="btn-secondary" onClick={load}>Retry</button></div>;
  const s = data?.summary || {};
  const cards = [
    { label: "Active sessions", value: s.activeSessions ?? 0, icon: Users, tone: "bg-[#08745B]/10 text-[#075B49]" },
    { label: "Successful logins (24h)", value: s.logins24h ?? 0, icon: LogIn, tone: "bg-[#16A36A]/12 text-[#16A36A]" },
    { label: "Failed logins (24h)", value: s.failedLogins24h ?? 0, icon: ShieldAlert, tone: "bg-[#DC4545]/12 text-[#DC4545]" },
    { label: "Active QR challenges", value: s.activeQrChallenges ?? 0, icon: Fingerprint, tone: "bg-[#0879D5]/14 text-[#065E9E]" },
    { label: "Pending invitations", value: s.pendingInvitations ?? 0, icon: Mail, tone: "bg-[#F5C45E]/18 text-[#96600F]" },
    { label: "Pending OTPs", value: s.pendingVerifications ?? 0, icon: KeyRound, tone: "bg-[#F5C45E]/18 text-[#96600F]" },
    { label: "Emails delivered (all time)", value: s.emailSent ?? 0, icon: Activity, tone: "bg-[#16A36A]/12 text-[#16A36A]" },
    { label: "Emails failed (all time)", value: s.emailFailed ?? 0, icon: XCircle, tone: "bg-[#DC4545]/12 text-[#DC4545]" },
  ];

  return (
    <div className="space-y-6">
      <div className="relative overflow-hidden rounded-[1.75rem] bg-gradient-to-br from-[#075B49] via-[#075B49] to-[#08745B] p-6 text-white shadow-[0_30px_70px_-30px_rgba(0,61,50,0.7)] sm:p-8">
        <div className="pointer-events-none absolute inset-0 bg-grid opacity-15" aria-hidden="true" />
        <div className="relative flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-3 py-1 text-xs font-semibold text-white/90 backdrop-blur"><ShieldCheck className="h-3.5 w-3.5" /> Security Center</span>
            <h2 className="mt-3 font-display text-[1.9rem] font-extrabold tracking-[-0.03em] sm:text-[2.4rem]">Account &amp; platform security</h2>
            <p className="mt-2 max-w-2xl text-sm text-white/80">Sessions, logins, password resets, role changes and tamper-evident audit chain status from real records.</p>
          </div>
          <button onClick={load} className="btn btn-white btn-sm"><RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /> Refresh</button>
        </div>
      </div>

      {error && <p role="alert" className="rounded-xl bg-[#DC4545]/10 px-4 py-3 text-sm text-[#B42323]">{error}</p>}

      <div className="grid grid-cols-2 gap-3.5 sm:gap-4 lg:grid-cols-4">
        {cards.map((c) => (
          <div key={c.label} className="card p-4 sm:p-5">
            <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${c.tone}`}><c.icon className="h-5 w-5" /></span>
            <p className="mt-3.5 font-display text-[1.7rem] font-extrabold leading-none tracking-tight text-primary">{c.value}</p>
            <p className="mt-1.5 text-xs font-semibold text-muted">{c.label}</p>
          </div>
        ))}
      </div>

      {/* Security posture */}
      <div className="grid gap-4 lg:grid-cols-3">
        <div className={`card p-5 ${s.auditChainValid ? "" : "ring-2 ring-[#DC4545]/40"}`}>
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-[0.12em] text-muted">Audit chain integrity</p>
            {s.auditChainValid ? <CheckCircle2 className="h-5 w-5 text-[#16A36A]" /> : <AlertTriangle className="h-5 w-5 text-[#DC4545]" />}
          </div>
          <p className={`mt-2 font-display text-lg font-extrabold ${s.auditChainValid ? "text-[#16A36A]" : "text-[#DC4545]"}`}>{s.auditChainValid ? "Intact" : "Tamper detected"}</p>
          <p className="mt-1 text-xs text-muted">{s.auditChecked ?? 0} hash-chained audit entries verified.</p>
          <Link href="/hr/audit" className="mt-3 inline-block text-xs font-semibold text-royal hover:underline">Open audit log →</Link>
        </div>
        <div className="card p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-[0.12em] text-muted">Email delivery (Brevo)</p>
            {data?.emailProvider?.configured ? <CheckCircle2 className="h-5 w-5 text-[#16A36A]" /> : <AlertTriangle className="h-5 w-5 text-[#F5C45E]" />}
          </div>
          <p className={`mt-2 font-display text-lg font-extrabold ${data?.emailProvider?.configured ? "text-[#16A36A]" : "text-[#96600F]"}`}>{data?.emailProvider?.configured ? "Configured" : "Not configured"}</p>
          <p className="mt-1 text-xs text-muted">From: {data?.emailProvider?.from}</p>
          {diag && (
            <div className="mt-2 space-y-1 rounded-lg bg-bg/60 px-2.5 py-2 font-mono text-[11px] text-muted">
              <p>Transport: <span className="font-bold text-primary">{diag.transport}</span>{diag.host ? ` · ${diag.host}${diag.port ? `:${diag.port}` : ""}` : ""}</p>
              <p>SMTP login domain: <span className="font-bold text-primary">{diag.loginDomain || "—"}</span></p>
              <p>Env: {Object.entries(diag.env || {}).map(([k, v]) => `${k}=${v ? "set" : "missing"}`).join(" · ")}</p>
            </div>
          )}
          <button onClick={sendTestEmail} disabled={testBusy} className="btn btn-secondary btn-sm mt-3 w-full">
            {testBusy ? "Sending test email…" : "Send test email to me"}
          </button>
          {testResult && (
            <p role="status" className={`mt-2 rounded-lg px-2.5 py-2 text-[11px] leading-relaxed ${testResult.ok ? "bg-[#16A36A]/10 text-[#0f7a4c]" : "bg-[#DC4545]/8 text-[#B42323]"}`}>
              {testResult.ok
                ? `Test email accepted for ${testResult.sentTo}. Check your inbox (and spam).${testResult.messageId ? ` Message ID: ${testResult.messageId}` : ""}`
                : `Test failed${testResult.responseCode ? ` (${testResult.responseCode})` : ""}${testResult.errorCode ? ` [${testResult.errorCode}]` : ""}: ${testResult.error}`}
            </p>
          )}
          {!data?.emailProvider?.configured && <p className="mt-2 rounded-lg bg-[#DC4545]/8 px-2.5 py-1.5 text-[11px] text-[#B42323]">Set BREVO_API_KEY (Brevo HTTP API key, starts with xkeysib-) or BREVO_SMTP_KEY + BREVO_SMTP_LOGIN (Brevo SMTP relay), plus EMAIL_FROM (Brevo-verified sender). Verification and reset emails cannot be sent without them.</p>}
        </div>
        <div className="card p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-[0.12em] text-muted">Your MFA</p>
            {s.currentUserMfa ? <ShieldCheck className="h-5 w-5 text-[#16A36A]" /> : <ShieldAlert className="h-5 w-5 text-[#F5C45E]" />}
          </div>
          <p className={`mt-2 font-display text-lg font-extrabold ${s.currentUserMfa ? "text-[#16A36A]" : "text-[#96600F]"}`}>{s.currentUserMfa ? "Enabled" : "Not enabled"}</p>
          <p className="mt-1 text-xs text-muted">Manage authenticator MFA from your account settings.</p>
          <Link href="/hr/settings" className="mt-3 inline-block text-xs font-semibold text-royal hover:underline">Account settings →</Link>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Sessions */}
        <div className="card overflow-hidden">
          <div className="flex items-center gap-2.5 px-5 pt-5 sm:px-6">
            <span className="icon-tile h-10 w-10 rounded-xl"><Smartphone className="h-5 w-5" /></span>
            <div><h3 className="font-display text-[16px] font-bold text-primary">Active sessions</h3><p className="text-xs text-muted">Signed-in devices across the platform.</p></div>
          </div>
          <div className="max-h-96 overflow-y-auto p-5 sm:p-6">
            {(data?.sessions || []).length === 0 ? <p className="text-sm text-muted">No active sessions.</p> : (
              <div className="space-y-2">
                {data.sessions.map((x: any) => (
                  <div key={x._id} className="rounded-xl border border-border bg-bg/40 px-3 py-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-bold text-primary">{x.userId?.name || "User"} <span className="font-normal capitalize text-muted">· {x.userId?.role}</span></p>
                      <span className="shrink-0 text-[10.5px] text-muted">{fmt(x.createdAt)}</span>
                    </div>
                    <p className="mt-0.5 text-muted">IP {x.ip || "unknown"}</p>
                    <p className="truncate text-[10.5px] text-muted">{x.userAgent}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Failed logins */}
        <div className="card overflow-hidden">
          <div className="flex items-center gap-2.5 px-5 pt-5 sm:px-6">
            <span className="icon-tile h-10 w-10 rounded-xl bg-[#DC4545]/10 text-[#DC4545]"><ShieldAlert className="h-5 w-5" /></span>
            <div><h3 className="font-display text-[16px] font-bold text-primary">Failed login attempts</h3><p className="text-xs text-muted">Recent blocked or wrong-password attempts.</p></div>
          </div>
          <div className="max-h-96 overflow-y-auto p-5 sm:p-6">
            {(data?.failedLogins || []).length === 0 ? <p className="text-sm text-muted">No failed login attempts recorded.</p> : (
              <div className="space-y-1.5">
                {data.failedLogins.map((e: any, i: number) => (
                  <div key={e._id || i} className="flex items-center justify-between gap-2 rounded-xl bg-[#DC4545]/5 px-3 py-2 text-xs">
                    <span className="min-w-0 truncate font-semibold text-primary">{e.email || e.metadata?.email || e.userId?.email || "unknown"} <span className="font-normal text-muted">· {e.type.replace(/_/g, " ")}</span></span>
                    <span className="shrink-0 text-[10.5px] text-muted">IP {e.ip || "—"} · {fmt(e.createdAt)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Password reset / role changes / revocations */}
        <div className="card overflow-hidden">
          <div className="flex items-center gap-2.5 px-5 pt-5 sm:px-6">
            <span className="icon-tile h-10 w-10 rounded-xl"><KeyRound className="h-5 w-5" /></span>
            <div><h3 className="font-display text-[16px] font-bold text-primary">Password reset activity</h3><p className="text-xs text-muted">Reset requests and completed resets.</p></div>
          </div>
          <div className="max-h-80 overflow-y-auto p-5 sm:p-6">
            {(data?.passwordResets || []).length === 0 ? <p className="text-sm text-muted">No password reset activity.</p> : (
              <div className="space-y-1.5">
                {data.passwordResets.map((e: any, i: number) => (
                  <div key={e._id || i} className="flex items-center justify-between gap-2 rounded-xl bg-bg/50 px-3 py-2 text-xs">
                    <span className="font-semibold text-primary">{e.email || "—"} <span className="font-normal text-muted">· {e.type.replace(/_/g, " ")}</span></span>
                    <span className="shrink-0 text-[10.5px] text-muted">{fmt(e.createdAt)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="card overflow-hidden">
          <div className="flex items-center gap-2.5 px-5 pt-5 sm:px-6">
            <span className="icon-tile h-10 w-10 rounded-xl"><ShieldCheck className="h-5 w-5" /></span>
            <div><h3 className="font-display text-[16px] font-bold text-primary">Role changes &amp; revocations</h3><p className="text-xs text-muted">Privilege changes, suspensions and session revocations.</p></div>
          </div>
          <div className="max-h-80 overflow-y-auto p-5 sm:p-6">
            {[...(data?.roleChanges || []), ...(data?.revocations || [])].length === 0 ? <p className="text-sm text-muted">No role changes or revocations recorded.</p> : (
              <div className="space-y-1.5">
                {[...(data?.roleChanges || []), ...(data?.revocations || [])].map((e: any, i: number) => (
                  <div key={e._id || i} className="flex items-center justify-between gap-2 rounded-xl bg-bg/50 px-3 py-2 text-xs">
                    <span className="font-semibold text-primary">{e.email || "—"} <span className="font-normal text-muted">· {e.type.replace(/_/g, " ")}{e.metadata?.from ? ` (${e.metadata.from} → ${e.metadata.to})` : ""}</span></span>
                    <span className="shrink-0 text-[10.5px] text-muted">{fmt(e.createdAt)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Suspicious + HR MFA */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="card p-5 sm:p-6">
          <h3 className="flex items-center gap-2 font-display text-[16px] font-bold text-primary"><AlertTriangle className="h-4 w-4 text-[#F5C45E]" /> Suspicious patterns</h3>
          <p className="mt-1 text-xs text-muted">IPs with 5+ failed attempts in 24h; emails with 10+ failed attempts in 7 days.</p>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <p className="mb-1.5 text-[10.5px] font-bold uppercase tracking-wide text-muted">By IP</p>
              {(data?.suspicious?.ips || []).length === 0 ? <p className="text-xs text-muted">None.</p> : data.suspicious.ips.map((x: any) => <div key={x.ip} className="mb-1 flex items-center justify-between rounded-lg bg-[#DC4545]/8 px-2.5 py-1.5 text-xs"><span className="font-mono text-primary">{x.ip}</span><span className="font-bold text-[#DC4545]">{x.count}</span></div>)}
            </div>
            <div>
              <p className="mb-1.5 text-[10.5px] font-bold uppercase tracking-wide text-muted">By email</p>
              {(data?.suspicious?.emails || []).length === 0 ? <p className="text-xs text-muted">None.</p> : data.suspicious.emails.map((x: any) => <div key={x.email} className="mb-1 flex items-center justify-between gap-2 rounded-lg bg-[#DC4545]/8 px-2.5 py-1.5 text-xs"><span className="truncate font-mono text-primary">{x.email}</span><span className="font-bold text-[#DC4545]">{x.count}</span></div>)}
            </div>
          </div>
        </div>
        <div className="card p-5 sm:p-6">
          <h3 className="flex items-center gap-2 font-display text-[16px] font-bold text-primary"><Fingerprint className="h-4 w-4 text-royal" /> HR MFA status</h3>
          <p className="mt-1 text-xs text-muted">Multi-factor authentication for HR administrators.</p>
          <div className="mt-4 space-y-2">
            {(data?.hrMfa || []).map((h: any) => (
              <div key={h.email + h.name} className="flex items-center justify-between gap-3 rounded-xl border border-border bg-bg/40 px-3.5 py-2.5 text-xs">
                <div className="min-w-0"><p className="truncate font-bold text-primary">{h.name}</p><p className="truncate text-muted">{h.email}</p></div>
                <div className="flex shrink-0 items-center gap-2"><span className="text-[10.5px] text-muted">Last login {fmt(h.lastLoginAt)}</span><Badge status={h.mfaEnabled ? "active" : "pending"}>{h.mfaEnabled ? "MFA on" : "MFA off"}</Badge></div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Recent security events */}
      <div className="card overflow-hidden">
        <div className="flex items-center gap-2.5 px-5 pt-5 sm:px-6">
          <span className="icon-tile h-10 w-10 rounded-xl"><Activity className="h-5 w-5" /></span>
          <div><h3 className="font-display text-[16px] font-bold text-primary">Recent security events</h3><p className="text-xs text-muted">Latest authentication and account activity.</p></div>
        </div>
        <div className="max-h-96 overflow-y-auto p-5 sm:p-6">
          {(data?.securityEvents || []).length === 0 ? <p className="text-sm text-muted">No security events yet.</p> : (
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>Event</th><th>Account</th><th>IP</th><th>Time</th></tr></thead>
                <tbody>
                  {data.securityEvents.map((e: any, i: number) => (
                    <tr key={e._id || i}>
                      <td><Badge status={e.type.includes("fail") || e.type.includes("blocked") || e.type.includes("suspend") ? "suspended" : e.type.includes("success") || e.type.includes("activated") || e.type.includes("verified") ? "active" : "pending"}>{e.type.replace(/_/g, " ")}</Badge></td>
                      <td className="text-primary">{e.userId?.name || e.email || "—"} <span className="text-xs text-muted">{e.userId?.role ? `· ${e.userId.role}` : ""}</span></td>
                      <td className="font-mono text-xs text-muted">{e.ip || "—"}</td>
                      <td className="whitespace-nowrap text-xs text-muted">{fmt(e.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      <div className="flex justify-end">
        <Link href="/hr/settings" className="btn btn-secondary btn-sm"><LogOut className="h-4 w-4" /> Account settings &amp; MFA</Link>
      </div>
    </div>
  );
}
