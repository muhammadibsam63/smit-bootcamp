"use client";
import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { KeyRound, Lock, Eye, EyeOff, ShieldCheck, Bell, MonitorSmartphone, LogOut, Loader2, CheckCircle2, AlertCircle, Info } from "@/components/icons";
import { useAuth } from "@/components/AuthContext";
import { MfaPanel } from "@/components/MfaPanel";

type Msg = { type: "ok" | "err"; text: string } | null;

function Notice({ msg }: { msg: Msg }) {
  return (
    <AnimatePresence>
      {msg && (
        <motion.div role={msg.type === "err" ? "alert" : "status"} initial={{ opacity: 0, y: -6, height: 0 }} animate={{ opacity: 1, y: 0, height: "auto" }} exit={{ opacity: 0, y: -6, height: 0 }} transition={{ duration: 0.2 }} className="overflow-hidden">
          <div className={`flex items-start gap-2 rounded-xl px-3.5 py-2.5 text-sm ${msg.type === "ok" ? "bg-[#16A36A]/10 text-[#08745B] dark:text-[#B9E5D5]" : "bg-[#DC4545]/10 text-[#B42323] dark:text-[#F3B4B4]"}`}>
            {msg.type === "ok" ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> : <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />} <span>{msg.text}</span>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function Toggle({ checked, onChange, label, description, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; description: string; disabled?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-4 rounded-2xl border border-border bg-bg/40 px-4 py-3.5">
      <div>
        <p className="text-sm font-semibold text-primary">{label}</p>
        <p className="mt-0.5 text-xs leading-relaxed text-muted">{description}</p>
      </div>
      <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled} onClick={() => onChange(!checked)} className={`relative mt-0.5 h-6.5 w-11 shrink-0 rounded-full transition-colors disabled:opacity-50 ${checked ? "bg-royal" : "bg-border"}`}>
        <motion.span layout transition={{ type: "spring", stiffness: 500, damping: 32 }} className={`absolute top-1 h-4.5 w-4.5 rounded-full bg-white shadow ${checked ? "left-[1.55rem]" : "left-1"}`} />
      </button>
    </div>
  );
}

function deviceLabel(ua: string) {
  if (!ua || ua === "Unknown device") return "Unknown device";
  const browser = /Edg\//.test(ua) ? "Edge" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "Browser";
  const os = /Windows/.test(ua) ? "Windows" : /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iOS" : /Mac OS X/.test(ua) ? "macOS" : /Linux/.test(ua) ? "Linux" : "Device";
  return `${browser} on ${os}`;
}

/** Shared account settings: password change, notification preferences and active sessions. */
export function AccountSettings({ showAccountInfo = true }: { showAccountInfo?: boolean }) {
  const { user, refresh, logout } = useAuth();
  const [record, setRecord] = useState<any>(null);
  const [sessions, setSessions] = useState<any[]>([]);
  const [pw, setPw] = useState({ current: "", next: "", confirm: "" });
  const [showPw, setShowPw] = useState({ current: false, next: false, confirm: false });
  const [changingPw, setChangingPw] = useState(false);
  const [pwMsg, setPwMsg] = useState<Msg>(null);
  const [prefs, setPrefs] = useState<any>({ emailNotifications: true, attendanceReminders: true, assignmentReminders: true, securityAlerts: true });
  const [prefMsg, setPrefMsg] = useState<Msg>(null);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [sessionMsg, setSessionMsg] = useState<Msg>(null);
  const [revoking, setRevoking] = useState(false);

  const loadSessions = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/sessions", { credentials: "include" });
      const json = await res.json();
      if (res.ok) setSessions(json.data?.items || []);
    } catch { /* ignore */ }
  }, []);

  useEffect(() => {
    if (!user?.id) return;
    fetch(`/api/users/${user.id}`, { credentials: "include" }).then((r) => r.json()).then((j) => {
      const rec = j.data?.user || j.data;
      if (rec) {
        setRecord(rec);
        setPrefs({ emailNotifications: true, attendanceReminders: true, assignmentReminders: true, securityAlerts: true, ...(rec.preferences || {}) });
      }
    }).catch(() => {});
    loadSessions();
  }, [user?.id, loadSessions]);

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwMsg(null);
    if (pw.next !== pw.confirm) { setPwMsg({ type: "err", text: "New password and confirmation do not match." }); return; }
    setChangingPw(true);
    try {
      const res = await fetch("/api/auth/change-password", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify({ currentPassword: pw.current, newPassword: pw.next }) });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not change password");
      setPwMsg({ type: "ok", text: "Password changed successfully." });
      setPw({ current: "", next: "", confirm: "" });
    } catch (e: any) { setPwMsg({ type: "err", text: e.message || "Could not change password" }); }
    setChangingPw(false);
  };

  const togglePref = async (key: string, value: boolean) => {
    const prev = prefs;
    setPrefs({ ...prefs, [key]: value });
    setPrefMsg(null); setSavingPrefs(true);
    try {
      const res = await fetch("/api/auth/preferences", { method: "PATCH", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify({ [key]: value }) });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not save preference");
      setPrefMsg({ type: "ok", text: "Notification preferences saved." });
    } catch (e: any) { setPrefs(prev); setPrefMsg({ type: "err", text: e.message || "Could not save preference" }); }
    setSavingPrefs(false);
  };

  const revokeOthers = async () => {
    setRevoking(true); setSessionMsg(null);
    try {
      const res = await fetch("/api/auth/sessions", { method: "DELETE", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify({ id: "others" }) });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not sign out other sessions");
      setSessionMsg({ type: "ok", text: json.data?.revoked ? `Signed out ${json.data.revoked} other session${json.data.revoked === 1 ? "" : "s"}.` : "No other active sessions found." });
      await loadSessions();
    } catch (e: any) { setSessionMsg({ type: "err", text: e.message || "Could not sign out other sessions" }); }
    setRevoking(false);
  };

  const revokeOne = async (id: string) => {
    setSessionMsg(null);
    try {
      const res = await fetch("/api/auth/sessions", { method: "DELETE", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify({ id }) });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not revoke session");
      setSessionMsg({ type: "ok", text: "Session signed out." });
      await loadSessions();
    } catch (e: any) { setSessionMsg({ type: "err", text: e.message || "Could not revoke session" }); }
  };

  const pwInputs = [
    { key: "current" as const, label: "Current password", auto: "current-password" },
    { key: "next" as const, label: "New password", auto: "new-password" },
    { key: "confirm" as const, label: "Confirm new password", auto: "new-password" },
  ];

  return (
    <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
      <div className="space-y-6">
        <form onSubmit={changePassword} className="card space-y-4 p-5 sm:p-6">
          <div className="flex items-center gap-2.5">
            <span className="icon-tile h-10 w-10 rounded-xl"><KeyRound className="h-5 w-5" /></span>
            <div><h3 className="font-display text-[16px] font-bold text-primary">Change password</h3><p className="text-xs text-muted">Use at least 12 characters with a letter and a number. Common passwords are blocked.</p></div>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            {pwInputs.map((f) => (
              <div key={f.key}>
                <label className="label" htmlFor={`acc-pw-${f.key}`}>{f.label}</label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                  <input id={`acc-pw-${f.key}`} type={showPw[f.key] ? "text" : "password"} autoComplete={f.auto} required className="input pl-10 pr-10" value={pw[f.key]} onChange={(e) => setPw({ ...pw, [f.key]: e.target.value })} />
                  <button type="button" onClick={() => setShowPw({ ...showPw, [f.key]: !showPw[f.key] })} aria-label={showPw[f.key] ? `Hide ${f.label}` : `Show ${f.label}`} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-muted hover:bg-light-blue hover:text-primary">
                    {showPw[f.key] ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
            ))}
          </div>
          <Notice msg={pwMsg} />
          <button type="submit" className="btn btn-primary" disabled={changingPw}>{changingPw ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />} {changingPw ? "Updating password…" : "Update password"}</button>
        </form>

        <div className="card space-y-4 p-5 sm:p-6">
          <div className="flex items-center gap-2.5">
            <span className="icon-tile h-10 w-10 rounded-xl"><Bell className="h-5 w-5" /></span>
            <div><h3 className="font-display text-[16px] font-bold text-primary">Notification preferences</h3><p className="text-xs text-muted">Choose which updates you want to receive. Changes save instantly.</p></div>
          </div>
          <div className="space-y-2.5">
            <Toggle checked={!!prefs.emailNotifications} onChange={(v) => togglePref("emailNotifications", v)} disabled={savingPrefs} label="General notifications" description="Announcements, results and important portal updates." />
            <Toggle checked={!!prefs.attendanceReminders} onChange={(v) => togglePref("attendanceReminders", v)} disabled={savingPrefs} label="Attendance reminders" description="Reminders to check in and check out during the daily shift." />
            <Toggle checked={!!prefs.assignmentReminders} onChange={(v) => togglePref("assignmentReminders", v)} disabled={savingPrefs} label="Assignment reminders" description="Alerts about new assignments and upcoming deadlines." />
            <Toggle checked={!!prefs.securityAlerts} onChange={(v) => togglePref("securityAlerts", v)} disabled={savingPrefs} label="Security alerts" description="Alerts about new sign-ins and account changes." />
          </div>
          <Notice msg={prefMsg} />
        </div>
      </div>

      <div className="space-y-6">
        <MfaPanel />
        {showAccountInfo && (
          <div className="card p-5 sm:p-6">
            <div className="flex items-center gap-2.5">
              <span className="icon-tile h-10 w-10 rounded-xl"><ShieldCheck className="h-5 w-5" /></span>
              <div><h3 className="font-display text-[16px] font-bold text-primary">Account</h3><p className="text-xs text-muted">Your portal account details.</p></div>
            </div>
            <dl className="mt-4 space-y-3 text-sm">
              <div className="flex items-center justify-between gap-3 border-b border-border pb-3"><dt className="text-muted">Name</dt><dd className="truncate font-semibold text-primary">{record?.name || user?.name}</dd></div>
              <div className="flex items-center justify-between gap-3 border-b border-border pb-3"><dt className="text-muted">Email</dt><dd className="truncate font-semibold text-primary">{record?.email || user?.email}</dd></div>
              <div className="flex items-center justify-between gap-3 border-b border-border pb-3"><dt className="text-muted">Role</dt><dd className="font-semibold capitalize text-primary">{record?.role || user?.role}</dd></div>
              <div className="flex items-center justify-between gap-3 border-b border-border pb-3"><dt className="text-muted">Two-factor (MFA)</dt><dd className={`font-semibold ${record?.mfaEnabled ? "text-success" : "text-muted"}`}>{record?.mfaEnabled ? "Enabled" : "Not enabled"}</dd></div>
              <div className="flex items-center justify-between gap-3"><dt className="text-muted">Last sign-in</dt><dd className="font-semibold text-primary">{record?.lastLoginAt ? new Date(record.lastLoginAt).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "—"}</dd></div>
            </dl>
            <p className="mt-4 flex items-start gap-2 rounded-xl bg-light-blue/60 px-3.5 py-2.5 text-xs leading-relaxed text-muted"><Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-royal" /> Name, email, role and permissions are managed by HR.</p>
          </div>
        )}

        <div className="card p-5 sm:p-6">
          <div className="flex items-center gap-2.5">
            <span className="icon-tile h-10 w-10 rounded-xl"><MonitorSmartphone className="h-5 w-5" /></span>
            <div><h3 className="font-display text-[16px] font-bold text-primary">Active sessions</h3><p className="text-xs text-muted">Devices signed in to your account.</p></div>
          </div>
          <div className="mt-4 space-y-2.5">
            {sessions.length === 0 ? <p className="rounded-xl border border-dashed border-border p-4 text-center text-sm text-muted">No active sessions found.</p> : sessions.map((s) => (
              <div key={s.id} className="flex items-start justify-between gap-3 rounded-2xl border border-border bg-bg/40 px-3.5 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-primary">{deviceLabel(s.userAgent)}{s.current && <span className="ml-2 rounded-full bg-[#16A36A]/12 px-2 py-0.5 text-[10px] font-bold text-[#08745B] dark:text-[#B9E5D5]">This device</span>}</p>
                  <p className="mt-0.5 text-[11.5px] text-muted">IP {s.ip} · signed in {new Date(s.createdAt).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</p>
                </div>
                {!s.current && <button onClick={() => revokeOne(s.id)} className="btn btn-ghost btn-sm shrink-0 text-muted hover:text-danger"><LogOut className="h-3.5 w-3.5" /> Sign out</button>}
              </div>
            ))}
          </div>
          <Notice msg={sessionMsg} />
          <div className="mt-4 flex flex-wrap gap-2">
            <button onClick={revokeOthers} disabled={revoking} className="btn btn-secondary btn-sm">{revoking ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <LogOut className="h-3.5 w-3.5" />} Sign out other sessions</button>
            <button onClick={() => { refresh(); logout(); }} className="btn btn-ghost btn-sm text-muted"><LogOut className="h-3.5 w-3.5" /> Sign out</button>
          </div>
        </div>
      </div>
    </div>
  );
}
