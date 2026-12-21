"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  UserRound, Mail, Phone, Camera, Save, Loader2, CheckCircle2, AlertCircle, Lock, Eye, EyeOff,
  ShieldCheck, MonitorSmartphone, Bell, Loader2 as Spinner, LogOut, KeyRound, Globe, Trash2, Info, RefreshCw,
} from "@/components/icons";
import { useAuth } from "@/components/AuthContext";
import { extractProfileRecord, profileDisplayFields } from "@/lib/uploads";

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

export default function StudentProfile() {
  const { user, refresh, logout } = useAuth();
  const [record, setRecord] = useState<any>(null);
  const [sessions, setSessions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [bio, setBio] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [imgFailedSrc, setImgFailedSrc] = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState<Msg>(null);
  const [uploadPct, setUploadPct] = useState<number | null>(null);
  const [avatarMsg, setAvatarMsg] = useState<Msg>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [loaded, setLoaded] = useState({ name: "", phone: "", bio: "", avatarUrl: "" });
  const [lastFile, setLastFile] = useState<File | null>(null);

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
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/users/${user.id}`, { credentials: "include" });
        const json = await res.json();
        if (!cancelled && res.ok) {
          const u: any = extractProfileRecord(json);
          setRecord(u);
          setName(u.name || "");
          setPhone(u.profile?.phone || "");
          setBio(u.profile?.bio || "");
          setAvatarUrl(u.profile?.avatarUrl || "");
          setLoaded({ name: u.name || "", phone: u.profile?.phone || "", bio: u.profile?.bio || "", avatarUrl: u.profile?.avatarUrl || "" });
          setPrefs({ emailNotifications: true, attendanceReminders: true, assignmentReminders: true, securityAlerts: true, ...(u.preferences || {}) });
        }
      } catch { /* ignore */ }
      if (!cancelled) { setLoading(false); loadSessions(); }
    })();
    return () => { cancelled = true; };
  }, [user?.id, loadSessions]);

  const clearPreview = useCallback(() => {
    setPreviewUrl((prev) => { if (prev) URL.revokeObjectURL(prev); return ""; });
  }, []);

  const uploadAvatar = (file: File) => {
    setAvatarMsg(null);
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) { setAvatarMsg({ type: "err", text: "Use a PNG, JPG or WEBP image." }); return; }
    if (file.size > 5 * 1024 * 1024) { setAvatarMsg({ type: "err", text: "Image is too large. Maximum size is 5 MB." }); return; }
    setLastFile(file);
    setPreviewUrl((prev) => { if (prev) URL.revokeObjectURL(prev); return URL.createObjectURL(file); });
    setUploadPct(1);
    const fd = new FormData(); fd.append("file", file); fd.append("purpose", "profile");
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/uploads"); xhr.withCredentials = true;
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) setUploadPct(Math.round((e.loaded / e.total) * 100)); };
    xhr.onload = async () => {
      setUploadPct(null);
      try {
        const json = JSON.parse(xhr.responseText);
        if (xhr.status < 200 || xhr.status >= 300 || !json.success) throw new Error(json.error || "Upload failed");
        const url = json.data.url;
        // Server already saved avatarUrl + publicId to the profile.
        setAvatarUrl(url);
        clearPreview();
        setLastFile(null);
        setLoaded((l) => ({ ...l, avatarUrl: url }));
        setRecord((r: any) => ({ ...r, profile: { ...(r?.profile || {}), avatarUrl: url } }));
        setAvatarMsg({ type: "ok", text: "Profile photo updated." });
        await refresh(); // sidebar + header avatar update immediately
      } catch (e: any) { clearPreview(); setAvatarMsg({ type: "err", text: e.message || "Could not upload photo" }); }
    };
    xhr.onerror = () => { setUploadPct(null); clearPreview(); setAvatarMsg({ type: "err", text: "Network error while uploading." }); };
    xhr.send(fd);
  };

  const detailsDirty = name !== loaded.name || phone !== loaded.phone || bio !== loaded.bio || avatarUrl !== loaded.avatarUrl;

  const resetDetails = () => {
    setName(loaded.name); setPhone(loaded.phone); setBio(loaded.bio); setAvatarUrl(loaded.avatarUrl);
    setProfileMsg(null);
  };

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const photo = avatarUrl.trim();
    if (photo) {
      let valid = false;
      try { valid = new URL(photo).protocol === "https:"; } catch { valid = false; }
      if (!valid) { setProfileMsg({ type: "err", text: "Profile photo URL must be a valid https:// link, or upload a photo instead." }); return; }
    }
    setSavingProfile(true); setProfileMsg(null);
    try {
      const res = await fetch(`/api/users/${user.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify({ name: name.trim() || record?.name, profile: { phone: phone.trim(), bio: bio.trim(), ...(avatarUrl.trim() ? { avatarUrl: avatarUrl.trim() } : {}) } }) });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not save profile");
      const saved = { name: name.trim() || record?.name || "", phone: phone.trim(), bio: bio.trim(), avatarUrl: photo || loaded.avatarUrl };
      setLoaded(saved);
      setRecord((r: any) => ({ ...r, name: saved.name, profile: { ...(r?.profile || {}), phone: saved.phone, bio: saved.bio, avatarUrl: saved.avatarUrl } }));
      await refresh();
      setProfileMsg({ type: "ok", text: "Profile saved." });
    } catch (e: any) { setProfileMsg({ type: "err", text: e.message || "Could not save profile" }); }
    setSavingProfile(false);
  };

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

  if (loading) {
    return <div className="space-y-6"><div className="skeleton h-40" /><div className="grid gap-6 lg:grid-cols-3"><div className="skeleton h-80 lg:col-span-2" /><div className="skeleton h-80" /></div></div>;
  }

  const display = profileDisplayFields(record);
  const initials = (record?.name || user?.name || "U").split(" ").map((w: string) => w[0]).slice(0, 2).join("").toUpperCase();
  const pwInputs = [
    { key: "current" as const, label: "Current password", auto: "current-password" },
    { key: "next" as const, label: "New password", auto: "new-password" },
    { key: "confirm" as const, label: "Confirm new password", auto: "new-password" },
  ];

  return (
    <div className="space-y-6">
      <div>
        <p className="eyebrow"><UserRound className="h-3.5 w-3.5" /> Account</p>
        <h2 className="mt-1.5 font-display text-[1.7rem] font-extrabold tracking-[-0.03em] text-primary">Profile &amp; Settings</h2>
        <p className="mt-1.5 text-sm text-muted">Manage your personal details, photo, password, security and notification preferences.</p>
      </div>

      {/* Identity card */}
      <div className="card overflow-hidden">
        <div className="relative h-24 bg-gradient-to-br from-[#DFF3E8] via-[#B9E5D5] to-[#F7EBC8]">
          <div className="absolute inset-0 bg-grid opacity-20" aria-hidden="true" />
          <div className="absolute -right-6 -top-10 h-32 w-32 rounded-full bg-[#F5C45E]/30 blur-2xl" aria-hidden="true" />
        </div>
        <div className="flex flex-col gap-4 px-5 pb-5 sm:flex-row sm:items-end sm:justify-between sm:px-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
            <div className="relative -mt-12 h-24 w-24 shrink-0">
              {((previewUrl || avatarUrl) && imgFailedSrc !== (previewUrl || avatarUrl)) ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={previewUrl || avatarUrl} alt="Profile photo" onError={() => setImgFailedSrc(previewUrl || avatarUrl)} className="h-24 w-24 rounded-2xl object-cover shadow-xl ring-4 ring-card outline outline-1 outline-[#E5B94F]/50" />
              ) : (
                <span className="flex h-24 w-24 items-center justify-center rounded-2xl bg-gradient-to-br from-[#F2D58A] to-[#E5B94F] font-display text-2xl font-extrabold text-[#075443] shadow-xl ring-4 ring-card outline outline-1 outline-[#E5B94F]/50">{initials}</span>
              )}
              <button type="button" onClick={() => fileRef.current?.click()} disabled={uploadPct != null} aria-label="Upload profile photo" className="absolute -bottom-2 -right-2 flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-card text-royal-dark shadow-lg transition hover:bg-light-blue dark:text-royal">
                {uploadPct != null ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
              </button>
              <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) uploadAvatar(f); e.target.value = ""; }} />
            </div>
            <div className="min-w-0 max-w-full sm:pb-1">
              <h3 className="break-words font-display text-xl font-extrabold leading-tight text-primary">{display.name || user?.name}</h3>
              <p className="break-all text-sm text-muted">{display.email || user?.email}</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                <span className="badge bg-light-blue text-royal-dark dark:text-royal max-w-full whitespace-normal break-words text-left">{display.role || user?.role}</span>
                <span className="badge bg-[#16A36A]/12 text-[#08745B] dark:text-[#B9E5D5] max-w-full whitespace-normal break-words text-left">{display.status || "active"}</span>
                <span className="badge bg-[#B9E5D5]/50 text-[#075B49] dark:text-[#B9E5D5] max-w-full whitespace-normal break-words text-left">{display.bootcamp}</span>
                <span className="badge bg-[#B9E5D5]/50 text-[#075B49] dark:text-[#B9E5D5] max-w-full whitespace-normal break-words text-left">{display.batch}</span>
                <span className="badge bg-[#F7EBC8]/70 text-[#7A5A12] dark:text-[#F5C45E] max-w-full whitespace-normal break-words text-left">{display.campus}</span>
              </div>
            </div>
          </div>
          <div className="sm:pb-1">
            <button type="button" onClick={() => fileRef.current?.click()} disabled={uploadPct != null} className="btn btn-secondary btn-sm min-h-10">
              {uploadPct != null ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Camera className="h-3.5 w-3.5" />} {uploadPct != null ? `Uploading ${uploadPct}%` : "Change photo"}
            </button>
          </div>
        </div>
        {uploadPct != null && <div className="mx-5 mb-4 h-1.5 overflow-hidden rounded-full bg-light-blue sm:mx-6"><div className="h-full rounded-full bg-royal transition-all" style={{ width: `${uploadPct}%` }} /></div>}
        {avatarMsg && (
          <div className="flex flex-wrap items-center gap-3 px-5 pb-4 sm:px-6">
            <div className="min-w-0 flex-1"><Notice msg={avatarMsg} /></div>
            {avatarMsg.type === "err" && lastFile && uploadPct == null && (
              <button type="button" onClick={() => uploadAvatar(lastFile)} className="btn btn-secondary btn-sm shrink-0">
                <RefreshCw className="h-3.5 w-3.5" /> Retry upload
              </button>
            )}
          </div>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.15fr_0.85fr]">
        <div className="space-y-6">
          {/* Personal details */}
          <form onSubmit={saveProfile} className="card space-y-4 p-5 sm:p-6">
            <div className="flex items-center gap-2.5">
              <span className="icon-tile h-10 w-10 rounded-xl"><UserRound className="h-5 w-5" /></span>
              <div><h3 className="font-display text-[16px] font-bold text-primary">Personal details</h3><p className="text-xs text-muted">Shown to your mentors and the campus team.</p></div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="pf-name">Full name</label>
                <input id="pf-name" className="input" required minLength={2} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
              </div>
              <div>
                <label className="label" htmlFor="pf-email">Email address <span className="font-normal text-muted">(managed by HR)</span></label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                  <input id="pf-email" className="input cursor-not-allowed pl-10 opacity-70" value={display.email || user?.email || ""} readOnly aria-readonly="true" />
                </div>
              </div>
              <div>
                <label className="label" htmlFor="pf-phone">Phone number</label>
                <div className="relative">
                  <Phone className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                  <input id="pf-phone" type="tel" autoComplete="tel" inputMode="tel" className="input pl-10" placeholder="+92 300 0000000" value={phone} onChange={(e) => setPhone(e.target.value)} />
                </div>
              </div>
              <div>
                <label className="label" htmlFor="pf-photo">Profile photo URL <span className="font-normal text-muted">(or upload above)</span></label>
                <div className="relative">
                  <Globe className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                  <input id="pf-photo" type="url" inputMode="url" autoComplete="off" className="input pl-10" placeholder="https://…" value={avatarUrl} onChange={(e) => setAvatarUrl(e.target.value)} aria-describedby="pf-photo-help" />
                </div>
                <p id="pf-photo-help" className="mt-1.5 text-xs leading-relaxed text-muted">Paste a direct https:// image link, or use Change photo above to upload a PNG, JPG or WEBP.</p>
              </div>
              <div className="sm:col-span-2">
                <label className="label" htmlFor="pf-bio">Short bio</label>
                <textarea id="pf-bio" className="input min-h-[90px]" maxLength={400} placeholder="A few lines about you and what you are learning…" value={bio} onChange={(e) => setBio(e.target.value)} />
              </div>
            </div>
            <Notice msg={profileMsg} />
            <div className="flex flex-wrap items-center gap-3">
              <button type="submit" className="btn btn-primary min-h-10" disabled={savingProfile}>{savingProfile ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} {savingProfile ? "Saving…" : "Save changes"}</button>
              <button type="button" className="btn btn-secondary min-h-10" disabled={!detailsDirty || savingProfile} onClick={resetDetails}>Cancel</button>
              {avatarUrl && <button type="button" className="btn btn-ghost btn-sm text-muted" onClick={async () => { try { const r = await fetch(`/api/users/${user!.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify({ profile: { avatarUrl: null, avatarPublicId: null } }) }); if (!r.ok) throw new Error((await r.json()).error || "Could not remove photo"); setAvatarUrl(""); setLoaded((l) => ({ ...l, avatarUrl: "" })); setRecord((r: any) => ({ ...r, profile: { ...(r?.profile || {}), avatarUrl: "" } })); setAvatarMsg({ type: "ok", text: "Profile photo removed." }); await refresh(); } catch (e: any) { setAvatarMsg({ type: "err", text: e.message }); } }}><Trash2 className="h-3.5 w-3.5" /> Remove photo</button>}
            </div>
          </form>

          {/* Password */}
          <form onSubmit={changePassword} className="card space-y-4 p-5 sm:p-6">
            <div className="flex items-center gap-2.5">
              <span className="icon-tile h-10 w-10 rounded-xl"><KeyRound className="h-5 w-5" /></span>
              <div><h3 className="font-display text-[16px] font-bold text-primary">Change password</h3><p className="text-xs text-muted">At least 6 characters.</p></div>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              {pwInputs.map((f) => (
                <div key={f.key}>
                  <label className="label" htmlFor={`pw-${f.key}`}>{f.label}</label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                    <input id={`pw-${f.key}`} type={showPw[f.key] ? "text" : "password"} autoComplete={f.auto} required className="input pl-10 pr-10" value={pw[f.key]} onChange={(e) => setPw({ ...pw, [f.key]: e.target.value })} />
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

          {/* Notification preferences */}
          <div className="card space-y-4 p-5 sm:p-6">
            <div className="flex items-center gap-2.5">
              <span className="icon-tile h-10 w-10 rounded-xl"><Bell className="h-5 w-5" /></span>
              <div><h3 className="font-display text-[16px] font-bold text-primary">Notification preferences</h3><p className="text-xs text-muted">Choose which updates you want to receive. Changes save instantly.</p></div>
            </div>
            <div className="space-y-2.5">
              <Toggle checked={!!prefs.emailNotifications} onChange={(v) => togglePref("emailNotifications", v)} disabled={savingPrefs} label="General notifications" description="Announcements, results and important portal updates." />
              <Toggle checked={!!prefs.attendanceReminders} onChange={(v) => togglePref("attendanceReminders", v)} disabled={savingPrefs} label="Attendance reminders" description="Reminders to check in and check out during your shift." />
              <Toggle checked={!!prefs.assignmentReminders} onChange={(v) => togglePref("assignmentReminders", v)} disabled={savingPrefs} label="Assignment reminders" description="Alerts about new assignments and upcoming deadlines." />
              <Toggle checked={!!prefs.securityAlerts} onChange={(v) => togglePref("securityAlerts", v)} disabled={savingPrefs} label="Security alerts" description="Alerts about new sign-ins and account changes." />
            </div>
            <Notice msg={prefMsg} />
          </div>
        </div>

        <div className="space-y-6">
          {/* Account & security */}
          <div className="card p-5 sm:p-6">
            <div className="flex items-center gap-2.5">
              <span className="icon-tile h-10 w-10 rounded-xl"><ShieldCheck className="h-5 w-5" /></span>
              <div><h3 className="font-display text-[16px] font-bold text-primary">Account &amp; security</h3><p className="text-xs text-muted">Your portal account details.</p></div>
            </div>
            <dl className="mt-4 space-y-3 text-sm">
              <div className="flex items-center justify-between gap-3 border-b border-border pb-3"><dt className="text-muted">Role</dt><dd className="font-semibold capitalize text-primary">{record?.role || user?.role}</dd></div>
              <div className="flex items-center justify-between gap-3 border-b border-border pb-3"><dt className="text-muted">Account status</dt><dd className="font-semibold capitalize text-success">{record?.status || "active"}</dd></div>
              <div className="flex items-center justify-between gap-3 border-b border-border pb-3"><dt className="text-muted">Bootcamp</dt><dd className="font-semibold text-primary">{display.bootcamp}</dd></div>
              <div className="flex items-center justify-between gap-3 border-b border-border pb-3"><dt className="text-muted">Batch</dt><dd className="font-semibold text-primary">{display.batch}</dd></div>
              <div className="flex items-center justify-between gap-3 border-b border-border pb-3"><dt className="text-muted">Campus</dt><dd className="font-semibold text-primary">{display.campus}</dd></div>
              <div className="flex items-center justify-between gap-3 border-b border-border pb-3"><dt className="text-muted">Two-factor (MFA)</dt><dd className={`font-semibold ${record?.mfaEnabled ? "text-success" : "text-muted"}`}>{record?.mfaEnabled ? "Enabled" : "Not enabled"}</dd></div>
              <div className="flex items-center justify-between gap-3 border-b border-border pb-3"><dt className="text-muted">Last sign-in</dt><dd className="font-semibold text-primary">{record?.lastLoginAt ? new Date(record.lastLoginAt).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "—"}</dd></div>
              <div className="flex items-center justify-between gap-3"><dt className="text-muted">Member since</dt><dd className="font-semibold text-primary">{record?.createdAt ? new Date(record.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—"}</dd></div>
            </dl>
            <p className="mt-4 flex items-start gap-2 rounded-xl bg-light-blue/60 px-3.5 py-2.5 text-xs leading-relaxed text-muted"><Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-royal" /> Email, role and account status are managed by HR. Ask HR if any of them need to change.</p>
          </div>

          {/* Sessions */}
          <div className="card p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="icon-tile h-10 w-10 rounded-xl"><MonitorSmartphone className="h-5 w-5" /></span>
                <div><h3 className="font-display text-[16px] font-bold text-primary">Active sessions</h3><p className="text-xs text-muted">Devices signed in to your account.</p></div>
              </div>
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
              <button onClick={revokeOthers} disabled={revoking} className="btn btn-secondary btn-sm">{revoking ? <Spinner className="h-3.5 w-3.5 animate-spin" /> : <LogOut className="h-3.5 w-3.5" />} Sign out other sessions</button>
              <button onClick={logout} className="btn btn-ghost btn-sm text-muted"><LogOut className="h-3.5 w-3.5" /> Sign out</button>
            </div>
          </div>

          {/* Privacy */}
          <div className="card bg-light-blue/45 p-5 sm:p-6">
            <h3 className="flex items-center gap-2 font-display text-[15px] font-bold text-primary"><Lock className="h-4 w-4 text-royal" /> Privacy</h3>
            <ul className="mt-3 space-y-2 text-sm leading-relaxed text-muted">
              <li className="flex items-start gap-2"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" /> Your profile is visible only inside the portal to you, your mentors, staff and HR.</li>
              <li className="flex items-start gap-2"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" /> There is no public student profile. Your email is never shown on public pages.</li>
              <li className="flex items-start gap-2"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" /> Location is requested only when you press Check In or Check Out. No background tracking runs.</li>
            </ul>
            <Link href="/privacy" className="btn btn-secondary btn-sm mt-4">Read privacy policy</Link>
          </div>
        </div>
      </div>
    </div>
  );
}
