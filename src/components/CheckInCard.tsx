"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { LogIn, LogOut, Clock, CheckCircle2, AlertCircle, CalendarDays, Timer, Navigation, ShieldCheck, ShieldOff, Loader2, Crosshair } from "@/components/icons";
import { formatTime, durationBetween, formatMinutes } from "@/lib/attendance";

type TodayData = { record: any; batch: any; date: string; policy: any; shift: any };
type GpsInfo = { shared?: boolean; verified?: boolean; distanceMeters?: number; accuracy?: number };
type Phase = "idle" | "locating" | "saving";

const EASE = [0.22, 1, 0.36, 1] as const;

function geoErrorMessage(e: any): string {
  if (e?.code === 1) return "Location is off. Please allow location for this site in your browser settings, then press Check In again.";
  if (e?.code === 2) return "Your location is not available right now. Move to an open area and try again.";
  if (e?.code === 3) return "Getting your location took too long. Please try again.";
  return e?.message || "Could not get your location.";
}

function getPosition(): Promise<{ latitude: number; longitude: number; accuracy: number }> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) { reject({ code: 0, message: "This browser does not support location." }); return; }
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ latitude: pos.coords.latitude, longitude: pos.coords.longitude, accuracy: Math.round(pos.coords.accuracy) }),
      (err) => reject({ code: err.code, message: err.message }),
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 }
    );
  });
}

export function CheckInCard({ onUpdate, title = "Today's Attendance" }: { onUpdate?: () => void; title?: string }) {
  const reduce = useReducedMotion();
  const [data, setData] = useState<TodayData | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState("");
  const [gps, setGps] = useState<GpsInfo | null>(null);
  const [flash, setFlash] = useState<"check-in" | "check-out" | null>(null);
  const [now, setNow] = useState<Date | null>(null);
  const busyRef = useRef(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/attendance/today", { credentials: "include" });
      const json = await res.json();
      if (res.ok) setData(json.data);
    } catch { /* keep the last state */ }
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  const tz = data?.policy?.timezone || "Asia/Karachi";
  const record = data?.record;
  const checkedIn = !!record?.checkInAt;
  const checkedOut = !!record?.checkOutAt;
  const batchName = data?.batch?.name || record?.batchId?.name;
  const policy = data?.policy;
  const geofenceOn = !!policy?.geofenceEnabled;

  const act = async (action: "check-in" | "check-out") => {
    if (busyRef.current) return; // one request only, even on fast double taps
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setError("You are offline. Check your internet connection and try again.");
      return;
    }
    busyRef.current = true;
    setBusy(true); setError(""); setFlash(null); setGps(null); setPhase("locating");

    // Location is requested only after the user presses Check In or Check Out.
    let coords: { latitude?: number; longitude?: number; accuracy?: number } = {};
    try {
      coords = await getPosition();
    } catch (e: any) {
      if (geofenceOn) {
        setError(geoErrorMessage(e));
        busyRef.current = false; setBusy(false); setPhase("idle");
        return;
      }
      setGps({ shared: false });
    }

    setPhase("saving");
    try {
      const res = await fetch(`/api/attendance/${action}`, {
        method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include",
        body: JSON.stringify(coords),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Something went wrong. Please try again.");
        setPhase("idle"); busyRef.current = false; setBusy(false);
        await load();
        return;
      }
      const g = json.data?.gps;
      setGps({ shared: g?.latitude != null, verified: !!g?.verified, distanceMeters: g?.distanceMeters, accuracy: g?.accuracy ?? coords.accuracy });
      await load();
      setFlash(action);
      busyRef.current = false; setBusy(false); setPhase("idle");
      window.setTimeout(() => setFlash(null), 2600);
      onUpdate?.();
    } catch {
      setError("Network error. Please try again.");
      setPhase("idle"); busyRef.current = false; setBusy(false);
    }
  };

  const clock = now ? new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: true }).format(now) : "--:--:--";
  const dateLabel = now ? new Intl.DateTimeFormat("en-GB", { timeZone: tz, weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(now) : "";
  const statusText = checkedOut ? "Checked Out" : checkedIn ? (record?.status === "late" ? "Checked In · Late" : "Checked In") : "Not Checked In";

  return (
    <div className="relative overflow-hidden rounded-[1.5rem] bg-gradient-to-br from-[#075B49] via-[#08745B] to-[#08745B] p-5 text-white shadow-[0_28px_60px_-28px_rgba(6,78,59,0.85)] sm:p-6">
      <div className="pointer-events-none absolute inset-0 bg-grid opacity-15" aria-hidden="true" />
      <div className="pointer-events-none absolute -right-16 -top-16 h-52 w-52 rounded-full bg-[#F5C45E]/30 blur-3xl" aria-hidden="true" />
      <div className="pointer-events-none absolute -bottom-20 -left-12 h-48 w-48 rounded-full bg-white/10 blur-3xl" aria-hidden="true" />

      <div className="relative flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-white/70"><CalendarDays className="h-3.5 w-3.5" /> {title}</p>
          <p className="mt-1 font-display text-[2rem] font-extrabold leading-tight tabular-nums tracking-tight sm:text-[2.3rem]">{clock}</p>
          <p className="mt-0.5 text-[13px] text-white/75">{dateLabel}</p>
        </div>
        <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold backdrop-blur ${checkedOut ? "bg-emerald-300/25 text-emerald-50" : checkedIn ? "bg-white/20 text-white" : "bg-white/12 text-white/85"}`}>
          <span className={`h-1.5 w-1.5 rounded-full ${checkedOut ? "bg-emerald-200" : checkedIn ? "bg-[#F8D488]" : "bg-white/60"}`} />
          {statusText}
        </span>
      </div>

      <div className="relative mt-4 flex flex-wrap gap-2 text-[11.5px] font-medium">
        {policy && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/12 px-3 py-1.5 text-white/85 backdrop-blur">
            <Clock className="h-3.5 w-3.5" /> Shift {policy.shiftStartLabel} – {policy.shiftEndLabel} · {policy.timezone}
          </span>
        )}
        {batchName && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/12 px-3 py-1.5 text-white/85 backdrop-blur">
            <CalendarDays className="h-3.5 w-3.5" /> {batchName}
          </span>
        )}
      </div>

      <div className="relative mt-5 grid grid-cols-3 gap-2.5">
        <div className="rounded-2xl bg-white/12 px-3 py-3 backdrop-blur">
          <p className="text-[10.5px] font-medium text-white/65">Check-in</p>
          <p className="mt-1 text-[15px] font-bold tabular-nums">{formatTime(record?.checkInAt, tz)}</p>
        </div>
        <div className="rounded-2xl bg-white/12 px-3 py-3 backdrop-blur">
          <p className="text-[10.5px] font-medium text-white/65">Check-out</p>
          <p className="mt-1 text-[15px] font-bold tabular-nums">{formatTime(record?.checkOutAt, tz)}</p>
        </div>
        <div className="rounded-2xl bg-white/12 px-3 py-3 backdrop-blur">
          <p className="text-[10.5px] font-medium text-white/65">Duration</p>
          <p className="mt-1 flex items-center gap-1.5 text-[15px] font-bold tabular-nums">
            <Timer className="h-3.5 w-3.5" />
            {record?.workedMinutes ? formatMinutes(record.workedMinutes) : durationBetween(record?.checkInAt, record?.checkOutAt || (checkedIn && now ? now : null))}
          </p>
        </div>
      </div>

      {/* GPS status line */}
      <div className="relative mt-4 flex items-start gap-2.5 rounded-2xl bg-white/10 px-3.5 py-2.5 text-[12px] leading-relaxed text-white/85 backdrop-blur">
        {geofenceOn ? <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#F8D488]" /> : <ShieldOff className="mt-0.5 h-4 w-4 shrink-0 text-white/70" />}
        <span>
          {gps?.verified
            ? <><strong className="font-bold text-white">Location verified.</strong> {typeof gps.distanceMeters === "number" ? `${gps.distanceMeters} m` : "Within range"} from {policy?.campusName || "campus"}{typeof gps.accuracy === "number" ? ` · accuracy ±${gps.accuracy} m` : ""}.</>
            : gps && gps.shared
              ? <><strong className="font-bold text-white">Location recorded.</strong> {typeof gps.distanceMeters === "number" ? `${gps.distanceMeters} m` : "Saved"} {typeof gps.distanceMeters === "number" && policy?.campusName ? `from ${policy.campusName}` : "with your attendance"}{typeof gps.accuracy === "number" ? ` · accuracy ±${gps.accuracy} m` : ""}. {geofenceOn ? "" : "Campus GPS check is off."}</>
              : gps && gps.shared === false
                ? <>Check-in continued <strong className="font-bold text-white">without location</strong>. Campus GPS check is off.</>
                : geofenceOn
                  ? <>Location is checked against <strong className="font-bold text-white">{policy?.campusName || "campus"}</strong> ({policy?.geofenceRadiusMeters || 150} m radius) when you press Check In or Check Out.</>
                  : <>Campus GPS check is currently off. Your location is recorded only if you allow it and press Check In or Check Out.</>}
        </span>
      </div>

      <AnimatePresence>
        {error && (
          <motion.div role="alert" initial={{ opacity: 0, y: -6, height: 0 }} animate={{ opacity: 1, y: 0, height: "auto" }} exit={{ opacity: 0, y: -6, height: 0 }} transition={{ duration: 0.2 }} className="relative overflow-hidden">
            <div className="mt-4 flex items-start gap-2 rounded-2xl border border-white/20 bg-[#7f1d1d]/45 px-3.5 py-3 text-[13px] leading-relaxed text-red-50 backdrop-blur">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> <span>{error}</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="relative mt-5">
        {loading ? (
          <div className="h-12 w-full animate-pulse rounded-2xl bg-white/12" />
        ) : checkedOut ? (
          <div className="flex items-center justify-center gap-2 rounded-2xl bg-emerald-300/20 py-3.5 text-sm font-bold text-emerald-50">
            <CheckCircle2 className="h-4.5 w-4.5" /> Attendance complete for today
          </div>
        ) : checkedIn ? (
          <motion.button
            onClick={() => act("check-out")} disabled={busy} whileTap={reduce ? undefined : { scale: 0.985 }}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#F5C45E] to-[#eec27d] text-[15px] font-bold text-[#075B49] shadow-lg shadow-black/10 transition hover:brightness-[1.04] disabled:opacity-70"
          >
            {busy ? <><Loader2 className="h-4 w-4 animate-spin" /> {phase === "locating" ? "Getting location…" : "Saving check-out…"}</> : <><LogOut className="h-4.5 w-4.5" /> Check Out</>}
          </motion.button>
        ) : (
          <motion.button
            onClick={() => act("check-in")} disabled={busy} whileTap={reduce ? undefined : { scale: 0.985 }}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-white text-[15px] font-bold text-[#075B49] shadow-lg shadow-black/10 transition hover:bg-[#EFF6F1] disabled:opacity-70"
          >
            {busy ? <><Loader2 className="h-4 w-4 animate-spin" /> {phase === "locating" ? "Getting location…" : "Saving check-in…"}</> : <><LogIn className="h-4.5 w-4.5" /> Check In</>}
          </motion.button>
        )}
        <p className="mt-3 flex items-center justify-center gap-1.5 text-center text-[11px] text-white/60">
          {busy && phase === "locating" ? <><Crosshair className="h-3 w-3 animate-spin" /> Asking your browser for location…</> : <><Navigation className="h-3 w-3" /> Location is requested only when you press a button. No background tracking.</>}
        </p>
      </div>

      <AnimatePresence>
        {flash && (
          <motion.div
            key={flash}
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: 14, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -8, scale: 0.97 }}
            transition={{ duration: 0.35, ease: EASE }}
            className="relative mt-4 flex items-center gap-2.5 rounded-2xl border border-emerald-200/40 bg-emerald-100/95 px-4 py-3 text-sm font-bold text-[#1c6b53] shadow-xl"
            role="status"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#16A36A] text-white"><CheckCircle2 className="h-4 w-4" /></span>
            {flash === "check-in" ? "Checked in successfully. Your attendance is saved." : "Checked out successfully. Working duration saved."}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
