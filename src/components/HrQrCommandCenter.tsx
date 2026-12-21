"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle, BadgeCheck, Building2, CheckCircle2, Clock, Expand, Loader2, LogIn, LogOut,
  Pause, Play, QrCode, RefreshCw, ShieldCheck, Square, Timer, UserCheck, XCircle,
} from "@/components/icons";

const KARACHI = "Asia/Karachi";
type Session = {
  id: string; publicId: string; status: string;
  campus: { id: string; name: string } | null;
  date: string; eligibleRoles: string[]; payload: string | null;
  tokenExpiresAt: string; serverNow: string;
};
type Live = {
  checkIns: number; checkOuts: number; rejected: number; late: number;
  missingCheckouts: number; activeSessions: number;
  recent: { id: string; name: string; role: string | null; action: string; status: string | null; reason: string | null; confirmationRef: string | null; at: string }[];
};

function fmtTime(iso?: string | null) {
  if (!iso) return "—";
  return new Date(iso).toLocaleTimeString("en-GB", { timeZone: KARACHI, hour: "numeric", minute: "2-digit", second: "2-digit", hour12: true });
}

export function HrQrCommandCenter({ onChanged }: { onChanged?: () => void }) {
  const [session, setSession] = useState<Session | null>(null);
  const [live, setLive] = useState<Live | null>(null);
  const [qr, setQr] = useState<{ payload: string; image: string } | null>(null);
  const qrImage = qr && session?.payload === qr.payload ? qr.image : "";
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [campuses, setCampuses] = useState<{ _id: string; name: string }[]>([]);
  const [campusId, setCampusId] = useState("");
  const [roles, setRoles] = useState<string[]>(["student", "mentor", "staff"]);
  const [nowMs, setNowMs] = useState(0);
  const [serverOffset, setServerOffset] = useState(0);
  const displayRef = useRef<HTMLDivElement | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/attendance/session", { credentials: "include" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.success === false) throw new Error(json.error || "Could not load the attendance session.");
      setSession(json.data.session);
      setLive(json.data.live);
      if (json.data.serverNow) setServerOffset(new Date(json.data.serverNow).getTime() - Date.now());
      setError("");
    } catch (e: any) {
      setError(e?.message || "Could not load the attendance session.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial data load
    void load();
    const t = setInterval(() => void load(), 10000);
    setNowMs(Date.now());
    const clock = setInterval(() => setNowMs(Date.now()), 1000);
    fetch("/api/campuses", { credentials: "include" }).then((r) => r.json()).then((j) => {
      const items = j.data?.items || [];
      if (Array.isArray(items)) { setCampuses(items); if (items.length === 1) setCampusId(String(items[0]._id)); }
    }).catch(() => {});
    return () => { clearInterval(t); clearInterval(clock); };
  }, [load]);

  useEffect(() => {
    let cancelled = false;
    if (!session?.payload) return;
    const payload = session.payload;
    import("qrcode").then(async ({ default: QRCode }) => {
      const image = await QRCode.toDataURL(payload, {
        width: 720, margin: 2, errorCorrectionLevel: "M",
        color: { dark: "#075443", light: "#FFFFFF" },
      });
      if (!cancelled) setQr({ payload, image });
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [session?.payload]);

  const act = async (label: string, fn: () => Promise<void>) => {
    setBusy(label); setError("");
    try { await fn(); await load(); onChanged?.(); }
    catch (e: any) { setError(e?.message || "Something went wrong. Please try again."); }
    finally { setBusy(""); }
  };

  const start = () => act("start", async () => {
    const res = await fetch("/api/attendance/session", {
      method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include",
      body: JSON.stringify({ ...(campusId ? { campusId } : {}), eligibleRoles: roles }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || json.success === false) throw new Error(json.error || "Could not start the session.");
  });

  const control = (action: "pause" | "resume" | "end" | "regenerate") => act(action, async () => {
    const res = await fetch("/api/attendance/session", {
      method: "PATCH", headers: { "Content-Type": "application/json" }, credentials: "include",
      body: JSON.stringify({ action }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || json.success === false) throw new Error(json.error || "Session action failed.");
  });

  const toggleRole = (role: string) =>
    setRoles((prev) => (prev.includes(role) ? prev.filter((r) => r !== role) : [...prev, role]));

  const serverNow = new Date(nowMs + serverOffset);
  const expiresIn = session ? Math.max(0, Math.round((new Date(session.tokenExpiresAt).getTime() - serverNow.getTime()) / 1000)) : 0;

  if (loading) return <div className="skeleton h-[32rem]" aria-label="Loading QR command center" />;

  return (
    <div className="space-y-6">
      {error && (
        <div className="flex items-start gap-3 rounded-2xl border border-[#C94C4C]/30 bg-[#C94C4C]/8 p-4 text-sm text-[#8F2D2D]" role="alert">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" /> <span>{error}</span>
          <button type="button" onClick={() => void load()} className="ml-auto font-semibold underline">Retry</button>
        </div>
      )}

      <div className="grid items-start gap-6 xl:grid-cols-[1.1fr_0.9fr]">
        {/* QR display */}
        <div ref={displayRef} className="overflow-hidden rounded-[1.75rem] bg-[#075443] text-white shadow-[0_30px_70px_-30px_rgba(7,84,67,0.8)]">
          <div className="flex flex-wrap items-center justify-between gap-3 p-5 sm:p-7">
            <div>
              <p className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-3 py-1 text-xs font-semibold">
                <QrCode className="h-3.5 w-3.5" /> HR QR COMMAND CENTER
              </p>
              <h3 className="mt-3 font-display text-2xl font-extrabold tracking-tight sm:text-3xl">Scan to mark attendance</h3>
              <p className="mt-1 text-sm text-white/80">Students, mentors and staff scan this QR from their own dashboards.</p>
            </div>
            <div className="text-right text-sm">
              <p className="font-semibold">{serverNow.toLocaleDateString("en-GB", { timeZone: KARACHI, weekday: "long", day: "numeric", month: "long", year: "numeric" })}</p>
              <p className="text-white/80">{fmtTime(serverNow.toISOString())} (Karachi)</p>
              {session?.campus && <p className="mt-1 inline-flex items-center gap-1 text-white/80"><Building2 className="h-3.5 w-3.5" /> {session.campus.name}</p>}
            </div>
          </div>

          <div className="px-5 pb-6 sm:px-7 sm:pb-8">
            {session?.status === "active" && qrImage ? (
              <div className="mx-auto w-full max-w-[26rem]">
                <div className="rounded-[1.5rem] bg-white p-4 shadow-xl">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={qrImage} alt="Attendance session QR code" className="aspect-square w-full" />
                </div>
                <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-sm">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/12 px-3 py-1.5 font-semibold"><span className="h-2 w-2 animate-pulse rounded-full bg-[#E5B94F]" /> Session live</span>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/12 px-3 py-1.5"><Timer className="h-4 w-4" /> Refreshes in {expiresIn}s</span>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/12 px-3 py-1.5"><ShieldCheck className="h-4 w-4" /> Dynamic secure QR</span>
                </div>
                <p className="mt-3 text-center text-xs text-white/70">Session {session.publicId} · For {session.eligibleRoles.join(", ")}</p>
              </div>
            ) : session?.status === "paused" ? (
              <div className="mx-auto max-w-md rounded-[1.5rem] border border-white/20 bg-white/10 p-8 text-center">
                <Pause className="mx-auto h-10 w-10 text-[#E5B94F]" />
                <p className="mt-3 font-display text-xl font-bold">Session paused</p>
                <p className="mt-1 text-sm text-white/80">Scanning is temporarily stopped. Resume to show a fresh QR.</p>
              </div>
            ) : (
              <div className="mx-auto max-w-md rounded-[1.5rem] border border-dashed border-white/30 bg-white/5 p-8 text-center">
                <QrCode className="mx-auto h-10 w-10 text-[#E5B94F]" />
                <p className="mt-3 font-display text-xl font-bold">No live session</p>
                <p className="mt-1 text-sm text-white/80">Choose campus and roles, then start an attendance session.</p>
              </div>
            )}

            <div className="mt-6 flex flex-wrap justify-center gap-2.5">
              {!session && (
                <button type="button" disabled={!!busy || !roles.length} onClick={start} className="inline-flex items-center gap-2 rounded-xl bg-[#E5B94F] px-5 py-3 font-bold text-[#075443] shadow transition hover:brightness-105 disabled:opacity-60">
                  {busy === "start" ? <Loader2 className="h-5 w-5 animate-spin" /> : <Play className="h-5 w-5" />} Start Attendance Session
                </button>
              )}
              {session?.status === "active" && (
                <>
                  <button type="button" disabled={!!busy} onClick={() => control("pause")} className="inline-flex items-center gap-2 rounded-xl bg-white/12 px-4 py-2.5 font-semibold transition hover:bg-white/20 disabled:opacity-60"><Pause className="h-4 w-4" /> Pause</button>
                  <button type="button" disabled={!!busy} onClick={() => control("regenerate")} className="inline-flex items-center gap-2 rounded-xl bg-white/12 px-4 py-2.5 font-semibold transition hover:bg-white/20 disabled:opacity-60"><RefreshCw className="h-4 w-4" /> Regenerate QR</button>
                  <button type="button" onClick={() => displayRef.current?.requestFullscreen?.().catch(() => {})} className="inline-flex items-center gap-2 rounded-xl bg-white/12 px-4 py-2.5 font-semibold transition hover:bg-white/20"><Expand className="h-4 w-4" /> Full Screen</button>
                </>
              )}
              {session?.status === "paused" && (
                <button type="button" disabled={!!busy} onClick={() => control("resume")} className="inline-flex items-center gap-2 rounded-xl bg-[#E5B94F] px-5 py-3 font-bold text-[#075443] disabled:opacity-60"><Play className="h-5 w-5" /> Resume Session</button>
              )}
              {session && (
                <button type="button" disabled={!!busy} onClick={() => control("end")} className="inline-flex items-center gap-2 rounded-xl bg-[#C94C4C] px-4 py-2.5 font-semibold text-white transition hover:brightness-110 disabled:opacity-60"><Square className="h-4 w-4" /> End Session</button>
              )}
            </div>
          </div>
        </div>

        {/* Config + live monitoring */}
        <div className="space-y-6">
          {!session && (
            <div className="card p-5 sm:p-6">
              <h4 className="font-display text-base font-bold text-primary">Session settings</h4>
              <label className="mt-4 block text-sm font-semibold text-primary" htmlFor="qr-campus">Campus</label>
              <select id="qr-campus" value={campusId} onChange={(e) => setCampusId(e.target.value)} className="input mt-1.5 w-full">
                <option value="">Select campus (optional)</option>
                {campuses.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
              </select>
              <p className="mt-4 text-sm font-semibold text-primary">Eligible roles</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {["student", "mentor", "staff"].map((role) => (
                  <button key={role} type="button" aria-pressed={roles.includes(role)} onClick={() => toggleRole(role)}
                    className={`rounded-full px-4 py-2 text-sm font-semibold capitalize transition ${roles.includes(role) ? "bg-[#087A60] text-white" : "bg-[#DDEFE7] text-[#075443]"}`}>
                    {role}
                  </button>
                ))}
              </div>
              <p className="mt-4 text-xs leading-relaxed text-muted">
                The QR refreshes automatically and old screenshots stop working. A rotating QR alone does not prove
                physical presence — keep the display supervised at the entrance.
              </p>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {[
              { label: "Check-ins today", value: live?.checkIns ?? 0, icon: LogIn },
              { label: "Check-outs today", value: live?.checkOuts ?? 0, icon: LogOut },
              { label: "Late today", value: live?.late ?? 0, icon: Clock },
              { label: "Missing check-outs", value: live?.missingCheckouts ?? 0, icon: AlertCircle },
              { label: "Rejected scans", value: live?.rejected ?? 0, icon: XCircle },
              { label: "Active sessions", value: live?.activeSessions ?? 0, icon: BadgeCheck },
            ].map((k) => (
              <div key={k.label} className="card p-4">
                <k.icon className="h-5 w-5 text-[#087A60]" />
                <p className="mt-2 font-display text-2xl font-extrabold text-primary">{k.value}</p>
                <p className="text-xs text-muted">{k.label}</p>
              </div>
            ))}
          </div>

          <div className="card p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <h4 className="inline-flex items-center gap-2 font-display text-base font-bold text-primary"><UserCheck className="h-5 w-5 text-[#087A60]" /> Live scan activity</h4>
              <span className="chip">Auto-refresh</span>
            </div>
            {!live?.recent.length ? (
              <p className="mt-4 rounded-2xl border border-dashed border-border p-6 text-center text-sm text-muted">
                No scans yet today. Start a session and ask students, mentors or staff to scan the QR.
              </p>
            ) : (
              <ul className="mt-4 max-h-96 space-y-2 overflow-y-auto pr-1">
                {live.recent.map((r) => (
                  <li key={r.id} className="flex items-center gap-3 rounded-2xl border border-border bg-bg/40 px-4 py-3">
                    {r.action === "rejected" ? <XCircle className="h-5 w-5 shrink-0 text-[#C94C4C]" /> : <CheckCircle2 className="h-5 w-5 shrink-0 text-[#087A60]" />}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-primary">{r.name} <span className="font-normal capitalize text-muted">· {r.role || ""}</span></p>
                      <p className="truncate text-xs text-muted">
                        {r.action === "rejected" ? r.reason || "Rejected" : r.action.replace("_", "-")}{r.status ? ` · ${r.status}` : ""}{r.confirmationRef ? ` · ${r.confirmationRef}` : ""}
                      </p>
                    </div>
                    <span className="shrink-0 text-xs text-muted">{fmtTime(r.at)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
