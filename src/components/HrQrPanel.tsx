"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  QrCode, RefreshCw, Loader2, CheckCircle2, AlertCircle, Timer, ShieldCheck,
  LogIn, LogOut, Clock3, Radio, Users, History,
} from "lucide-react";

type QrSession = {
  id: string;
  url: string;
  status: "active" | "consumed" | "expired" | "replaced";
  issuedAt: string;
  expiresAt: string;
  ttlSeconds: number;
  issuer: string;
};

type RecentScan = {
  id: string;
  name: string;
  role: string;
  studentId?: string;
  batch?: string | null;
  method?: string;
  action: "check_in" | "check_out";
  status?: string | null;
  at: string;
};

type QrState = {
  session: QrSession | null;
  consumed: { at: string; by: string } | null;
  policy: {
    timezone: string;
    shiftStart: string;
    shiftEnd: string;
    shiftStartLabel: string;
    shiftEndLabel: string;
    graceMinutes: number;
    minWorkedMinutes: number;
    enforceShiftWindow: boolean;
    qrTtlSeconds: number;
  };
  today: { checkIns: number; checkOuts: number; present: number; late: number; absent: number };
  recent: RecentScan[];
  serverNow: string;
};

const POLL_MS = 2000;

function initials(name: string) {
  return (name || "?").split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase();
}

function fmtTime(value?: string | null) {
  if (!value) return "—";
  return new Date(value).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: true });
}

function fmtExact(value?: string | null) {
  if (!value) return "—";
  return new Date(value).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: true });
}

export function HrQrPanel() {
  const reduce = useReducedMotion();
  const [state, setState] = useState<QrState | null>(null);
  const [qr, setQr] = useState("");
  const [qrUrl, setQrUrl] = useState("");
  const [loading, setLoading] = useState(true);
  const [rotating, setRotating] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [now, setNow] = useState(() => Date.now());

  const busyRef = useRef(false);
  const prevSessionRef = useRef<string | null>(null);
  const prevRecentRef = useRef<string | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);

  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(""), 7000);
    return () => window.clearTimeout(t);
  }, [notice]);

  const renderQr = useCallback(async (url: string) => {
    const QRCode = (await import("qrcode")).default;
    const img = await QRCode.toDataURL(url, {
      width: 420, margin: 2, errorCorrectionLevel: "M", color: { dark: "#0B1F3A", light: "#ffffff" },
    });
    if (!mountedRef.current) return;
    setQr(img);
    setQrUrl(url);
  }, []);

  const applyState = useCallback(async (data: QrState, announce = true) => {
    const prevId = prevSessionRef.current;
    const prevRecent = prevRecentRef.current;
    const nextSession = data.session;
    if (nextSession && nextSession.status === "active" && nextSession.url !== qrUrl) {
      await renderQr(nextSession.url);
    }
    if (nextSession?.id) prevSessionRef.current = nextSession.id;

    const latest = data.recent[0];
    if (latest?.id) {
      if (announce && prevRecent && latest.id !== prevRecent && (prevId || prevRecent)) {
        const verb = latest.action === "check_in" ? "checked in" : "checked out";
        setNotice(`${latest.name} ${verb} at ${fmtTime(latest.at)}. A new QR code was generated automatically.`);
      }
      prevRecentRef.current = latest.id;
    }
    if (mountedRef.current) setState(data);
  }, [qrUrl, renderQr]);

  const rotate = useCallback(async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setRotating(true);
    setError("");
    try {
      const res = await fetch("/api/attendance/qr-token", { method: "POST", credentials: "include", cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not generate a new QR code.");
      const d = json.data as QrSession;
      await renderQr(d.url);
      prevSessionRef.current = d.id;
      setState((prev) => (prev ? { ...prev, session: d } : {
        session: d, consumed: null,
        policy: { timezone: "Asia/Karachi", shiftStart: "17:00", shiftEnd: "23:00", shiftStartLabel: "5:00 PM", shiftEndLabel: "11:00 PM", graceMinutes: 15, minWorkedMinutes: 120, enforceShiftWindow: false, qrTtlSeconds: d.ttlSeconds },
        today: { checkIns: 0, checkOuts: 0, present: 0, late: 0, absent: 0 }, recent: [], serverNow: new Date().toISOString(),
      }));
    } catch (e: any) {
      if (mountedRef.current) setError(e.message || "Could not generate a new QR code.");
    } finally {
      busyRef.current = false;
      if (mountedRef.current) setRotating(false);
    }
  }, [renderQr]);

  const refresh = useCallback(async (announce = true) => {
    if (busyRef.current) return;
    busyRef.current = true;
    try {
      const res = await fetch("/api/attendance/qr-token", { credentials: "include", cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not load the QR session.");
      const data = json.data as QrState;
      await applyState(data, announce);
      if (!data.session || data.session.status !== "active" || new Date(data.session.expiresAt).getTime() <= Date.now()) {
        busyRef.current = false;
        await rotate();
        return;
      }
      if (mountedRef.current) setError("");
    } catch (e: any) {
      if (mountedRef.current) setError(e.message || "Could not load the QR session.");
    } finally {
      busyRef.current = false;
      if (mountedRef.current) setLoading(false);
    }
  }, [applyState, rotate]);

  // First load: show an active QR or create one right away.
  useEffect(() => {
    void refresh(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Poll the server while the tab is visible so a successful student scan
  // rotates the QR on screen without a manual refresh.
  useEffect(() => {
    const tick = () => {
      if (document.visibilityState !== "visible" || busyRef.current) return;
      void refresh(true);
    };
    const id = window.setInterval(tick, POLL_MS);
    const onVisible = () => { if (document.visibilityState === "visible") tick(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [refresh]);

  const session = state?.session;
  const remaining = session ? Math.max(0, Math.ceil((new Date(session.expiresAt).getTime() - now) / 1000)) : 0;
  const active = !!session && session.status === "active" && remaining > 0;
  const ttl = Math.max(20, session?.ttlSeconds || 60);
  const progress = Math.min(1, remaining / ttl);
  const urgent = active && remaining <= 10;
  const policy = state?.policy;
  const today = state?.today;
  const recent = state?.recent || [];

  // When the countdown reaches zero, rotate the token automatically.
  useEffect(() => {
    if (!session || session.status !== "active" || remaining > 0 || rotating || loading) return;
    const t = window.setTimeout(() => { void rotate(); }, 400);
    return () => window.clearTimeout(t);
  }, [session, remaining, rotating, loading, rotate]);

  const stats = [
    { label: "Check-ins", value: today?.checkIns ?? 0, icon: LogIn, tone: "bg-[#1769E0]/10 text-[#1256B8] dark:text-[#7bb3e6]" },
    { label: "Check-outs", value: today?.checkOuts ?? 0, icon: LogOut, tone: "bg-[#16A36A]/12 text-[#1f755b] dark:text-[#72cfb1]" },
    { label: "On time", value: today?.present ?? 0, icon: CheckCircle2, tone: "bg-[#1256B8]/10 text-[#1256B8] dark:text-[#7bb3e6]" },
    { label: "Late", value: today?.late ?? 0, icon: Clock3, tone: "bg-[#F2BE55]/18 text-[#a8701f] dark:text-[#edc283]" },
  ];

  return (
    <div className="grid gap-5 lg:grid-cols-[1.02fr_0.98fr] lg:gap-6">
      {/* ---------- QR card ---------- */}
      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-light-blue/35 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <span className="icon-tile h-10 w-10 rounded-xl"><QrCode className="h-5 w-5" /></span>
            <div>
              <h3 className="font-display text-[16px] font-bold text-primary">Attendance QR</h3>
              <p className="text-xs text-muted">Students scan this code with their phone camera.</p>
            </div>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
              active ? "bg-[#16A36A]/12 text-[#16A36A]" : "bg-[#F2BE55]/20 text-[#a8701f] dark:text-[#edc283]"
            }`}
            role="status"
            aria-live="polite"
          >
            <span className={`h-1.5 w-1.5 rounded-full ${active ? "animate-pulse bg-[#16A36A]" : "bg-[#a8701f]"}`} />
            {active ? "Active" : loading || rotating ? "Refreshing" : "Inactive"}
          </span>
        </div>

        <div className="p-4 sm:p-6">
          <div className="flex flex-col items-center">
            {/* QR frame */}
            <div className="relative w-full max-w-[19rem]">
              <div className="pointer-events-none absolute -inset-2 rounded-[2rem] bg-gradient-to-br from-[#1769E0]/10 via-transparent to-[#F2BE55]/15 blur-xl" aria-hidden="true" />
              <div className={`relative rounded-[1.75rem] border-2 p-3 transition sm:p-4 ${active ? "border-royal/25 bg-white shadow-[0_22px_50px_-24px_rgba(23,105,224,0.65)]" : "border-border bg-white/60"}`}>
                {/* corner accents */}
                {active && (
                  <>
                    <span className="pointer-events-none absolute left-2 top-2 h-5 w-5 rounded-tl-xl border-l-[3px] border-t-[3px] border-royal/60" aria-hidden="true" />
                    <span className="pointer-events-none absolute right-2 top-2 h-5 w-5 rounded-tr-xl border-r-[3px] border-t-[3px] border-royal/60" aria-hidden="true" />
                    <span className="pointer-events-none absolute bottom-2 left-2 h-5 w-5 rounded-bl-xl border-b-[3px] border-l-[3px] border-royal/60" aria-hidden="true" />
                    <span className="pointer-events-none absolute bottom-2 right-2 h-5 w-5 rounded-br-xl border-b-[3px] border-r-[3px] border-royal/60" aria-hidden="true" />
                  </>
                )}
                <AnimatePresence mode="wait">
                  {active && qr ? (
                    <motion.div
                      key={session?.id || "qr"}
                      initial={reduce ? false : { opacity: 0, scale: 0.94 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={reduce ? undefined : { opacity: 0, scale: 0.94 }}
                      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={qr} alt="HR attendance QR code" className="aspect-square w-full rounded-2xl" />
                    </motion.div>
                  ) : (
                    <motion.div
                      key="placeholder"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      className="flex aspect-square w-full flex-col items-center justify-center rounded-2xl border-2 border-dashed border-border bg-bg/40 p-4 text-center"
                    >
                      {loading || rotating ? (
                        <>
                          <Loader2 className="h-9 w-9 animate-spin text-royal" />
                          <p className="mt-2 text-xs text-muted">Generating a fresh QR code…</p>
                        </>
                      ) : (
                        <>
                          <QrCode className="h-10 w-10 text-royal/50" />
                          <p className="mt-2 text-xs text-muted">No active QR code. Press Generate New QR.</p>
                        </>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>

            {/* Countdown */}
            <div className="mt-4 w-full max-w-xs">
              {active ? (
                <>
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <span className="flex items-center gap-1.5 font-semibold text-primary">
                      <Timer className={`h-4 w-4 ${urgent ? "text-[#a8701f]" : "text-royal"}`} /> Expires in
                    </span>
                    <span
                      className={`inline-flex h-8 min-w-[3.4rem] items-center justify-center rounded-xl px-2 font-display text-base font-extrabold tabular-nums ${
                        urgent ? "bg-[#F2BE55]/20 text-[#a8701f] dark:text-[#edc283]" : "bg-light-blue text-royal-dark"
                      }`}
                      aria-label={`QR expires in ${remaining} seconds`}
                    >
                      {remaining}s
                    </span>
                  </div>
                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-light-blue" role="progressbar" aria-valuemin={0} aria-valuemax={ttl} aria-valuenow={remaining}>
                    <div
                      className={`h-full rounded-full transition-[width] duration-1000 ease-linear ${urgent ? "bg-gradient-to-r from-[#F2BE55] to-[#d08a2f]" : "bg-gradient-to-r from-[#1256B8] to-[#1769E0]"}`}
                      style={{ width: `${Math.max(4, Math.round(progress * 100))}%` }}
                    />
                  </div>
                </>
              ) : (
                <p className="text-center text-sm font-semibold text-muted">
                  {rotating || loading ? "Generating a new QR code…" : "QR code is not active right now."}
                </p>
              )}
            </div>

            <button onClick={() => void rotate()} disabled={rotating || loading} className="btn btn-primary mt-4 w-full max-w-xs">
              {rotating ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
              {rotating ? "Generating…" : "Generate New QR"}
            </button>

            <p className="mt-3 flex items-center gap-1.5 text-[11px] font-medium text-muted">
              <Radio className="h-3.5 w-3.5 text-[#16A36A]" /> Live screen. Updates automatically after every valid scan.
            </p>

            <AnimatePresence>
              {notice && (
                <motion.p
                  role="status"
                  aria-live="polite"
                  initial={reduce ? false : { opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduce ? undefined : { opacity: 0, y: -6 }}
                  className="mt-3 flex w-full items-start gap-2 rounded-xl bg-[#16A36A]/10 px-3 py-2.5 text-xs font-semibold text-[#1f755b] dark:text-[#72cfb1]"
                >
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> {notice}
                </motion.p>
              )}
            </AnimatePresence>
            {error && (
              <p role="alert" className="mt-3 flex w-full items-start gap-2 rounded-xl bg-[#c94747]/10 px-3 py-2.5 text-xs font-medium text-[#a83a3a] dark:text-[#f0a3a3]">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
              </p>
            )}

            {/* Session info */}
            <div className="mt-5 grid w-full grid-cols-2 gap-2 text-left sm:grid-cols-3">
              <div className="rounded-xl border border-border bg-bg/40 px-3 py-2.5">
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted">Session</p>
                <p className="mt-0.5 truncate font-mono text-xs font-bold text-primary">{session ? `#${session.id.slice(-6)}` : "—"}</p>
              </div>
              <div className="rounded-xl border border-border bg-bg/40 px-3 py-2.5">
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted">Issued by</p>
                <p className="mt-0.5 truncate text-xs font-bold text-primary">{session?.issuer || "—"}</p>
              </div>
              <div className="col-span-2 rounded-xl border border-border bg-bg/40 px-3 py-2.5 sm:col-span-1">
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted">Validity</p>
                <p className="mt-0.5 text-xs font-bold text-primary">One scan · {ttl}s</p>
              </div>
            </div>

            {policy && (
              <p className="mt-3 w-full rounded-xl bg-light-blue/50 px-3.5 py-2.5 text-[11.5px] leading-relaxed text-muted">
                <strong className="font-semibold text-primary">Shift:</strong> {policy.shiftStartLabel} – {policy.shiftEndLabel} ·{" "}
                {policy.enforceShiftWindow ? "scans accepted only inside the shift window" : "shift window not enforced"} · QR scans do not use GPS.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* ---------- Side column ---------- */}
      <div className="space-y-5 lg:space-y-6">
        {/* Today's stats */}
        <div className="card overflow-hidden">
          <div className="flex items-center gap-2.5 px-4 pt-5 sm:px-6">
            <span className="icon-tile h-10 w-10 rounded-xl"><Users className="h-5 w-5" /></span>
            <div>
              <h3 className="font-display text-[16px] font-bold text-primary">Today&apos;s attendance</h3>
              <p className="text-xs text-muted">Live counters from the database.</p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-4 sm:p-6">
            {stats.map((s) => (
              <div key={s.label} className="rounded-2xl border border-border bg-bg/40 p-3.5">
                <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${s.tone}`}><s.icon className="h-4 w-4" /></span>
                <p className="mt-3 font-display text-2xl font-extrabold tabular-nums text-primary">{s.value}</p>
                <p className="text-xs text-muted">{s.label}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Recent scans */}
        <div className="card overflow-hidden">
          <div className="flex items-center justify-between gap-3 px-4 pt-5 sm:px-6">
            <div className="flex items-center gap-2.5">
              <span className="icon-tile h-10 w-10 rounded-xl"><History className="h-5 w-5" /></span>
              <div>
                <h3 className="font-display text-[16px] font-bold text-primary">Recent scans</h3>
                <p className="text-xs text-muted">Latest QR check-ins and check-outs.</p>
              </div>
            </div>
            <span className="rounded-full bg-light-blue px-2.5 py-1 text-[11px] font-bold text-royal-dark">{recent.length}</span>
          </div>
          <div className="p-4 sm:p-6">
            {recent.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-border px-4 py-8 text-center">
                <QrCode className="mx-auto h-8 w-8 text-royal/40" />
                <p className="mt-2 text-sm font-semibold text-primary">No QR scans yet today</p>
                <p className="mt-1 text-xs text-muted">As soon as a student scans the QR code, the scan appears here and a fresh QR is shown.</p>
              </div>
            ) : (
              <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                <AnimatePresence initial={false}>
                  {recent.map((r) => (
                    <motion.div
                      key={r.id}
                      initial={reduce ? false : { opacity: 0, y: -6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={reduce ? undefined : { opacity: 0 }}
                      className="flex items-center gap-3 rounded-2xl border border-border bg-bg/40 px-3.5 py-2.5"
                    >
                      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[11px] font-extrabold ${
                        r.action === "check_in" ? "bg-[#1769E0]/12 text-[#1256B8] dark:text-[#7bb3e6]" : "bg-[#16A36A]/12 text-[#1f755b] dark:text-[#72cfb1]"
                      }`}>{initials(r.name)}</span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <p className="truncate text-sm font-semibold text-primary">{r.name}</p>
                          <span className="rounded-full bg-bg px-1.5 py-0.5 text-[10px] font-bold text-muted ring-1 ring-border">{r.method === "qr" ? "QR" : r.method || "QR"}</span>
                        </div>
                        <p className="truncate text-[11px] text-muted">{r.studentId || "—"}{r.batch ? ` · ${r.batch}` : ""}</p>
                        <p className="text-[11px] tabular-nums text-muted">{fmtExact(r.at)}{r.status === "late" ? " · late" : ""}</p>
                      </div>
                      <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                        r.action === "check_in" ? "bg-[#1769E0]/10 text-[#1256B8] dark:text-[#7bb3e6]" : "bg-[#16A36A]/12 text-[#1f755b] dark:text-[#72cfb1]"
                      }`}>
                        {r.action === "check_in" ? <LogIn className="h-3 w-3" /> : <LogOut className="h-3 w-3" />}
                        {r.action === "check_in" ? "Check-in" : "Check-out"}
                      </span>
                    </motion.div>
                  ))}
                </AnimatePresence>
              </div>
            )}
          </div>
        </div>

        {/* How it works */}
        <div className="card overflow-hidden">
          <div className="flex items-center gap-2.5 px-4 pt-5 sm:px-6">
            <span className="icon-tile h-10 w-10 rounded-xl"><ShieldCheck className="h-5 w-5" /></span>
            <div>
              <h3 className="font-display text-[16px] font-bold text-primary">How it works</h3>
              <p className="text-xs text-muted">Four simple steps, secured on the server.</p>
            </div>
          </div>
          <div className="space-y-2.5 p-4 text-sm text-muted sm:p-6">
            {[
              "HR opens the Attendance QR tab. The server creates a random single-use token and shows it as a QR code.",
              "A student scans the QR with their phone camera after signing in. The portal opens the scan page automatically.",
              "The server checks the student, enrollment, shift and today's record, records check-in or check-out, and uses up the token.",
              "Right after a valid scan a fresh QR code appears on this screen automatically. Old QR codes and screenshots never work again.",
            ].map((text, i) => (
              <div key={i} className="flex items-start gap-3 rounded-2xl border border-border bg-bg/40 p-3.5">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#1256B8] to-[#1769E0] text-xs font-bold text-white">{i + 1}</span>
                <p className="text-[13px] leading-relaxed">{text}</p>
              </div>
            ))}
            <div className="mt-3 rounded-2xl bg-[#F2BE55]/15 px-3.5 py-3 text-xs leading-relaxed text-[#8a5a16] dark:text-[#edc283]">
              The QR code rotates only after a successful student scan or when the timer runs out. Students who cannot scan can use the Check In / Check Out buttons in their own portal (GPS applies there only if HR enables it).
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
