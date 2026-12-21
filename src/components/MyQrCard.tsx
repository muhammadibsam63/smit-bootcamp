"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  QrCode, RefreshCw, Loader2, ShieldCheck, Timer, AlertCircle, CheckCircle2,
  LogIn, LogOut, Clock3, CalendarDays, History, Building2, GraduationCap, BadgeCheck,
} from "@/components/icons";

/**
 * Personal attendance QR. The owner only *shows* this code; only HR scans it.
 * POST /api/attendance/qr/challenge -> { success, data: ChallengeData }
 * Errors -> { success: false, error: "precise reason" }
 */
type NamedRef = string | { id?: string; name?: string | null; code?: string | null } | null | undefined;
type Profile = {
  name?: string | null;
  role?: string | null;
  userCode?: string | null;
  avatarUrl?: string | null;
  department?: string | null;
  // Server sends { id, name } objects; older payloads sent plain strings.
  batch?: NamedRef;
  bootcamp?: NamedRef;
  campus?: NamedRef;
};

function refName(v: NamedRef): string {
  if (!v) return "";
  return typeof v === "string" ? v : v.name || "";
}
type TodayInfo = {
  date?: string | null;
  status?: string | null;
  checkInAt?: string | null;
  checkOutAt?: string | null;
  workedMinutes?: number | null;
  shiftLabel?: string | null;
  timezone?: string | null;
};
type HistoryItem = {
  date?: string | null;
  status?: string | null;
  checkInAt?: string | null;
  checkOutAt?: string | null;
  workedMinutes?: number | null;
  method?: string | null;
};
type Monthly = { present?: number; late?: number; absent?: number; total?: number };
type CheckoutInfo = { eligible?: boolean; eligibleAt?: string | null; message?: string | null };
type ChallengeData = {
  payload: string;
  expiresAt: string;
  ttlSeconds?: number;
  action?: "check_in" | "check_out" | string;
  checkout?: CheckoutInfo | boolean | string | null;
  profile?: Profile | null;
  today?: TodayInfo | null;
  history?: HistoryItem[] | null;
  monthly?: Monthly | null;
};

const TZ = "Asia/Karachi";
const REFRESH_BEFORE_MS = 5_000;

function fmtTime(iso?: string | null, tz = TZ) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("en-GB", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: tz }).format(d);
}

function fmtDate(value?: string | null, tz = TZ) {
  // Plain YYYY-MM-DD: anchor at UTC noon so the Karachi date never shifts.
  const d = value
    ? /^\d{4}-\d{2}-\d{2}$/.test(value)
      ? new Date(`${value}T12:00:00Z`)
      : new Date(value)
    : new Date();
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: tz,
  }).format(d);
}

function fmtShortDate(value?: string | null, tz = TZ) {
  if (!value) return "—";
  const d = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T12:00:00Z`) : new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: tz }).format(d);
}

function fmtDuration(minutes?: number | null) {
  if (minutes == null || !Number.isFinite(minutes) || minutes < 0) return "—";
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} hr` : `${h} hr ${m} min`;
}

function initials(name?: string | null) {
  const parts = (name || "").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "";
  return (parts[0][0] + (parts[1]?.[0] || "")).toUpperCase();
}

function titleCase(value?: string | null) {
  if (!value) return "";
  return value.replace(/[_-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

const STATUS_STYLE: Record<string, string> = {
  present: "bg-[#16A36A]/12 text-[#08745B] dark:text-[#B9E5D5]",
  late: "bg-[#F5C45E]/20 text-[#96600F] dark:text-[#F8D488]",
  absent: "bg-[#DC4545]/12 text-[#B42323] dark:text-[#F3B4B4]",
  excused: "bg-[#0879D5]/15 text-[#065E9E] dark:text-[#BFE0F5]",
};

export function MyQrCard({
  onChanged,
  showHistory = true,
  showMonthly = true,
}: {
  onChanged?: () => void;
  showHistory?: boolean;
  showMonthly?: boolean;
}) {
  const reduce = useReducedMotion();
  const [data, setData] = useState<ChallengeData | null>(null);
  // Profile/today/history/monthly: present on success AND on eligibility
  // errors. Keeping them separate from the QR payload is what stops the
  // header collapsing to a "?" placeholder when the student is ineligible.
  const [page, setPage] = useState<Partial<ChallengeData> | null>(null);
  const [errorCode, setErrorCode] = useState("");
  const [qrImage, setQrImage] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const [avatarBroken, setAvatarBroken] = useState(false);
  const inFlight = useRef(false);
  const mounted = useRef(true);
  const dataRef = useRef<ChallengeData | null>(null);
  const completeRef = useRef(false);
  useEffect(() => { dataRef.current = data; }, [data]);

  const load = useCallback(async (manual = false) => {
    if (inFlight.current) return;
    inFlight.current = true;
    if (manual || !dataRef.current) setRefreshing(true);
    try {
      const res = await fetch("/api/attendance/qr/challenge", { method: "POST", credentials: "include" });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success || !json?.data?.payload) {
        throw Object.assign(new Error(json?.error || "Could not load your QR code. Please try again."), {
          status: res.status,
          code: json?.code || "",
          pageData: json?.data || null,
        });
      }
      const next = json.data as ChallengeData;
      const QRCode = (await import("qrcode")).default;
      const image = await QRCode.toDataURL(next.payload, {
        width: 560, margin: 2, errorCorrectionLevel: "M",
        color: { dark: "#075B49", light: "#ffffff" },
      });
      if (!mounted.current) return;
      setData(next);
      setPage(next);
      setQrImage(image);
      setAvatarBroken(false);
      setError("");
      setErrorCode("");
      setNow(Date.now());
      onChanged?.();
    } catch (e) {
      if (!mounted.current) return;
      const err = e as Error & { status?: number; code?: string; pageData?: Partial<ChallengeData> | null };
      setError(err.message || "Could not load your QR code. Please try again.");
      setErrorCode(err.code || "");
      if (err.pageData) setPage(err.pageData);
    } finally {
      inFlight.current = false;
      if (mounted.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [onChanged]);

  useEffect(() => {
    mounted.current = true;
    load();
    return () => { mounted.current = false; };
  }, [load]);

  // 1s tick for the countdown / live duration.
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);

  const expiresMs = data ? new Date(data.expiresAt).getTime() : 0;
  const remaining = data ? Math.max(0, Math.ceil((expiresMs - now) / 1000)) : 0;
  const expired = !!data && remaining <= 0;

  // Auto-refresh shortly before expiry; also catch up when the tab wakes up.
  // If a refresh failed and the code has expired, keep retrying every 5s
  // instead of leaving a dead QR on screen.
  const lastAttempt = useRef(0);
  useEffect(() => {
    if (expired && !completeRef.current && Date.now() - lastAttempt.current > 5000) {
      lastAttempt.current = Date.now();
      load();
    }
  }, [expired, now, load]);
  useEffect(() => {
    if (!data || error) return;
    const delay = expiresMs - REFRESH_BEFORE_MS - Date.now();
    const t = window.setTimeout(() => load(), Math.max(0, delay));
    const onVisible = () => {
      if (document.visibilityState === "visible" && expiresMs - Date.now() <= REFRESH_BEFORE_MS) load();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearTimeout(t);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [data, error, expiresMs, load]);

  const profile = page?.profile ?? data?.profile;
  const today = page?.today ?? data?.today;
  const tz = today?.timezone || TZ;
  const checkout =
    (typeof page?.checkout === "object" && page.checkout) ||
    (typeof data?.checkout === "object" && data.checkout) ||
    null;
  // Only a real completion counts. CHECKOUT_TOO_EARLY is also HTTP 409 and
  // must not be shown as "Attendance complete".
  const complete =
    (!!today?.checkInAt && !!today?.checkOutAt) ||
    errorCode === "ATTENDANCE_COMPLETE" ||
    /attendance (is )?complete|already (checked out|completed)/i.test(error);
  useEffect(() => { completeRef.current = complete; }, [complete]);
  const needsHr = /enrol|assign|batch|bootcamp|department|not found|no active/i.test(error) && !complete;
  const tooEarly =
    (errorCode === "CHECKOUT_TOO_EARLY" || /too early|eligible|available at|minimum/i.test(error)) && !complete;
  const actionLabel = data?.action === "check_out" ? "Check-out QR" : "Check-in QR";
  const statusLabel = today?.checkOutAt
    ? "Checked out"
    : today?.checkInAt
      ? "Checked in"
      : titleCase(today?.status) || "Not checked in yet";
  const liveMinutes =
    today?.workedMinutes ??
    (today?.checkInAt
      ? Math.max(0, Math.floor(((today.checkOutAt ? new Date(today.checkOutAt).getTime() : now) - new Date(today.checkInAt).getTime()) / 60000))
      : null);
  const ttl = data?.ttlSeconds && data.ttlSeconds > 0 ? data.ttlSeconds : Math.max(remaining, 1);
  const progress = Math.min(100, Math.max(0, (remaining / ttl) * 100));
  const history = (page?.history ?? data?.history ?? []).slice(0, 10);
  const monthly = page?.monthly ?? data?.monthly;
  const place =
    [refName(profile?.bootcamp), refName(profile?.batch), refName(profile?.campus)].filter(Boolean).join(" · ") ||
    profile?.department ||
    "";

  return (
    <section id="my-qr" aria-labelledby="my-qr-heading" className="card scroll-mt-24 overflow-hidden">
      {/* Header */}
      <div className="bg-gradient-to-br from-[#075B49] via-[#075B49] to-[#08745B] p-5 text-white sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-white/70">
              <QrCode className="h-3.5 w-3.5" aria-hidden="true" /> My Attendance QR
            </p>
            <h3 id="my-qr-heading" className="mt-1 font-display text-lg font-extrabold tracking-tight">
              Show this QR at the entrance
            </h3>
            <p className="mt-0.5 text-xs text-white/75">The authorized scanner records check-in or check-out automatically. You do not need to scan anything.</p>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white/12 px-3 py-1.5 text-[11px] font-bold ring-1 ring-white/20">
            <span className={`h-1.5 w-1.5 rounded-full ${complete ? "bg-[#16A36A]" : today?.checkInAt ? "bg-[#16A36A]" : "bg-white/60"}`} aria-hidden="true" />
            {complete ? "Complete" : statusLabel}
          </span>
        </div>

        <div className="mt-5 flex items-center gap-3.5">
          {profile?.avatarUrl && !avatarBroken ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={profile.avatarUrl}
              alt=""
              onError={() => setAvatarBroken(true)}
              className="h-14 w-14 shrink-0 rounded-2xl object-cover ring-2 ring-white/30"
            />
          ) : (
            <span aria-hidden="true" className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[#E7F4ED] font-display text-lg font-extrabold text-[#075B49] ring-2 ring-white/30">
              {initials(profile?.name) || <QrCode className="h-6 w-6" aria-hidden="true" />}
            </span>
          )}
          <div className="min-w-0">
            <p className="truncate font-display text-[17px] font-bold leading-tight">{profile?.name || "Your attendance QR"}</p>
            <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-white/80">
              {profile?.userCode && <span className="font-mono font-semibold tracking-wide">{profile.userCode}</span>}
              {profile?.role && (
                <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2 py-0.5 text-[10.5px] font-bold uppercase tracking-wide">
                  <BadgeCheck className="h-3 w-3" aria-hidden="true" /> {titleCase(profile.role)}
                </span>
              )}
            </p>
            {place && (
              <p className="mt-1 flex items-center gap-1 truncate text-xs text-white/70">
                {refName(profile?.bootcamp) || refName(profile?.batch)
                  ? <GraduationCap className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  : <Building2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                <span className="truncate">{place}</span>
              </p>
            )}
          </div>
        </div>
      </div>

      <div className="p-5 sm:p-6">
        {/* Today summary */}
        <dl className="grid grid-cols-2 gap-2.5 text-center sm:grid-cols-4">
          <div className="rounded-2xl bg-[#E7F4ED]/70 px-2 py-3 dark:bg-white/5">
            <dt className="flex items-center justify-center gap-1 text-[10.5px] font-bold uppercase tracking-wider text-muted">
              <CalendarDays className="h-3 w-3" aria-hidden="true" /> Today
            </dt>
            <dd className="mt-1 text-[12.5px] font-bold leading-snug text-primary">{fmtDate(today?.date, tz)}</dd>
          </div>
          <div className="rounded-2xl bg-[#E7F4ED]/70 px-2 py-3 dark:bg-white/5">
            <dt className="flex items-center justify-center gap-1 text-[10.5px] font-bold uppercase tracking-wider text-muted">
              <LogIn className="h-3 w-3" aria-hidden="true" /> Check in
            </dt>
            <dd className="mt-1 font-display text-[15px] font-extrabold tabular-nums text-primary">{fmtTime(today?.checkInAt, tz)}</dd>
          </div>
          <div className="rounded-2xl bg-[#E7F4ED]/70 px-2 py-3 dark:bg-white/5">
            <dt className="flex items-center justify-center gap-1 text-[10.5px] font-bold uppercase tracking-wider text-muted">
              <LogOut className="h-3 w-3" aria-hidden="true" /> Check out
            </dt>
            <dd className="mt-1 font-display text-[15px] font-extrabold tabular-nums text-primary">{fmtTime(today?.checkOutAt, tz)}</dd>
          </div>
          <div className="rounded-2xl bg-[#E7F4ED]/70 px-2 py-3 dark:bg-white/5">
            <dt className="flex items-center justify-center gap-1 text-[10.5px] font-bold uppercase tracking-wider text-muted">
              <Clock3 className="h-3 w-3" aria-hidden="true" /> Duration
            </dt>
            <dd className="mt-1 font-display text-[15px] font-extrabold tabular-nums text-primary">{fmtDuration(liveMinutes)}</dd>
          </div>
        </dl>
        {(today?.shiftLabel || today?.status) && (
          <p className="mt-3 flex flex-wrap items-center justify-center gap-2 text-xs text-muted">
            {today?.shiftLabel && (
              <span className="chip"><Timer className="h-3 w-3" aria-hidden="true" /> Shift: {today.shiftLabel}</span>
            )}
            {today?.status && (
              <span className={`badge ${STATUS_STYLE[today.status.toLowerCase()] || "bg-light-blue text-royal-dark dark:text-royal"}`}>
                {titleCase(today.status)}
              </span>
            )}
          </p>
        )}

        {/* QR / states */}
        <div className="mt-5 flex flex-col items-center">
          {loading && !data ? (
            <div className="flex flex-col items-center gap-3" role="status" aria-label="Loading your QR code">
              <div className="skeleton h-60 w-60 rounded-3xl" aria-hidden="true" />
              <div className="skeleton h-3 w-40" aria-hidden="true" />
              <p className="text-xs text-muted">Loading your QR code…</p>
            </div>
          ) : complete ? (
            <motion.div
              initial={reduce ? false : { opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              className="flex w-full max-w-xs flex-col items-center rounded-3xl bg-[#16A36A]/10 px-5 py-8 text-center"
              role="status"
            >
              <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[#16A36A] text-white">
                <CheckCircle2 className="h-7 w-7" aria-hidden="true" />
              </span>
              <p className="mt-3 font-display text-base font-extrabold text-primary">Attendance complete</p>
              <p className="mt-1 text-xs leading-relaxed text-muted">
                {today?.checkInAt || today?.checkOutAt
                  ? `In ${fmtTime(today?.checkInAt, tz)} · Out ${fmtTime(today?.checkOutAt, tz)} · ${fmtDuration(liveMinutes)}`
                  : error || "Your attendance for today is complete. See you next shift."}
              </p>
            </motion.div>
          ) : error && !data ? (
            <div className="flex w-full max-w-sm flex-col items-center rounded-3xl bg-[#DC4545]/8 px-5 py-7 text-center" role="alert">
              <AlertCircle className="h-9 w-9 text-[#DC4545]" aria-hidden="true" />
              <p className="mt-2.5 text-sm font-bold leading-snug text-primary">{error}</p>
              {(needsHr || errorCode === "NOT_ELIGIBLE") && (
                <p className="mt-1.5 text-xs leading-relaxed text-muted">
                  Next step: contact HR and ask them to check your batch and enrollment. After HR fixes it, press Try again.
                </p>
              )}
              {!needsHr && errorCode !== "NOT_ELIGIBLE" && !tooEarly && (
                <p className="mt-1.5 text-xs leading-relaxed text-muted">
                  Next step: check your internet connection, then press Try again.
                </p>
              )}
              {tooEarly && checkout?.eligibleAt && (
                <p className="mt-1.5 text-xs text-muted">Check-out opens at {fmtTime(checkout.eligibleAt, tz)}.</p>
              )}
            </div>
          ) : expired ? (
            <div className="flex h-60 w-60 flex-col items-center justify-center gap-2 rounded-3xl border-2 border-dashed border-[#DC4545]/40 bg-[#DC4545]/5 px-6 text-center" role="status">
              <Timer className="h-9 w-9 text-[#DC4545]" aria-hidden="true" />
              <p className="font-display text-base font-extrabold text-primary">QR expired</p>
              <p className="text-xs leading-relaxed text-muted">This code is no longer valid. A new code is loading automatically. If it does not appear, press Refresh QR.</p>
            </div>
          ) : data && qrImage ? (
            <motion.div
              key={data.expiresAt}
              initial={reduce ? false : { opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={reduce ? { duration: 0 } : { duration: 0.25 }}
              className="flex flex-col items-center"
            >
              <p className="mb-2.5 inline-flex items-center gap-1.5 rounded-full bg-[#E7F4ED] px-3 py-1 text-[11px] font-bold uppercase tracking-wide text-[#075B49] dark:bg-white/10 dark:text-[#7FC1EA]">
                {data.action === "check_out" ? <LogOut className="h-3 w-3" aria-hidden="true" /> : <LogIn className="h-3 w-3" aria-hidden="true" />}
                {actionLabel}
              </p>
              <div className="rounded-3xl border-2 border-[#08745B]/25 bg-white p-3 shadow-[0_18px_40px_-20px_rgba(6,78,59,0.55)]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={qrImage}
                  alt={`Your personal ${actionLabel.toLowerCase()} QR code. Show it to HR.`}
                  className="h-56 w-56 rounded-2xl sm:h-60 sm:w-60"
                />
              </div>
              <div className="mt-3.5 w-56 sm:w-60">
                <p className="flex items-center justify-between text-xs font-semibold text-muted">
                  <span className="inline-flex items-center gap-1.5">
                    <Timer className="h-3.5 w-3.5 text-royal" aria-hidden="true" /> Valid for
                  </span>
                  <span role="timer" aria-label={`QR code valid for ${remaining} seconds`} className="font-display text-sm font-extrabold tabular-nums text-primary">
                    {remaining}s
                  </span>
                </p>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[#E7F4ED] dark:bg-white/10" aria-hidden="true">
                  <div
                    className={`h-full rounded-full motion-safe:transition-[width] motion-safe:duration-1000 motion-safe:ease-linear ${remaining <= 10 ? "bg-[#DC4545]" : "bg-gradient-to-r from-[#08745B] to-[#16A36A]"}`}
                    style={{ width: `${progress}%` }}
                  />
                </div>
                <p className="mt-1.5 text-center text-[11px] text-muted">A new code loads automatically before this one ends.</p>
              </div>
            </motion.div>
          ) : null}

          {error && data && !complete && (
            <p role="alert" className="mt-4 flex w-full max-w-sm items-start gap-2 rounded-xl bg-[#DC4545]/10 px-3.5 py-2.5 text-xs font-medium text-[#B42323] dark:text-[#F3B4B4]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{error}{needsHr ? " Please contact HR." : ""}</span>
            </p>
          )}
          {checkout?.message && !error && !complete && (
            <p role="status" className="mt-4 flex w-full max-w-sm items-start gap-2 rounded-xl bg-[#E7F4ED] px-3.5 py-2.5 text-xs font-medium text-[#075B49] dark:bg-white/5 dark:text-[#7FC1EA]">
              <Timer className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{checkout.message}{checkout.eligibleAt ? ` Available at ${fmtTime(checkout.eligibleAt, tz)}.` : ""}</span>
            </p>
          )}

          {!complete && (
            <button
              type="button"
              onClick={() => load(true)}
              disabled={refreshing}
              aria-label="Refresh my attendance QR code"
              className="btn btn-primary mt-4 w-full max-w-xs"
            >
              {refreshing
                ? <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" />
                : <RefreshCw className="h-4 w-4" aria-hidden="true" />}
              {refreshing ? "Refreshing…" : error && !data ? "Try again" : "Refresh QR"}
            </button>
          )}

          <p className="mt-4 flex w-full items-start gap-2 rounded-2xl bg-[#E7F4ED]/60 px-3.5 py-3 text-[12px] leading-relaxed text-muted dark:bg-white/5">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-royal" aria-hidden="true" />
            <span>
              <strong className="font-semibold text-primary">Show this QR at the entrance. Only the authorized scanner can scan it.</strong>{" "}
              The code is personal, works once, and expires quickly — do not share a screenshot.
            </span>
          </p>
        </div>

        {/* Monthly summary */}
        {showMonthly && monthly && (
          <div className="mt-6">
            <h4 className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted">This month</h4>
            <dl className="mt-2 grid grid-cols-4 gap-2.5 text-center">
              {[
                { label: "Present", value: monthly.present ?? 0, tone: "text-[#08745B] dark:text-[#B9E5D5]" },
                { label: "Late", value: monthly.late ?? 0, tone: "text-[#96600F] dark:text-[#F8D488]" },
                { label: "Absent", value: monthly.absent ?? 0, tone: "text-[#B42323] dark:text-[#F3B4B4]" },
                { label: "Total", value: monthly.total ?? 0, tone: "text-primary" },
              ].map((s) => (
                <div key={s.label} className="rounded-2xl border border-border bg-bg/40 px-2 py-3">
                  <dd className={`font-display text-xl font-extrabold tabular-nums ${s.tone}`}>{s.value}</dd>
                  <dt className="mt-0.5 text-[11px] font-semibold text-muted">{s.label}</dt>
                </div>
              ))}
            </dl>
          </div>
        )}

        {/* History */}
        {showHistory && (
          <div id="attendance-history" className="mt-6 scroll-mt-24">
            <h4 className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-muted">
              <History className="h-3.5 w-3.5" aria-hidden="true" /> Attendance history
            </h4>
            {loading && !data ? (
              <div className="mt-2 skeleton h-24" aria-hidden="true" />
            ) : history.length === 0 ? (
              <p className="mt-2 rounded-2xl border border-dashed border-border px-4 py-5 text-center text-xs text-muted">
                No attendance history yet. Your records will appear here after your QR is scanned at the entrance.
              </p>
            ) : (
              <ul className="mt-2 space-y-2">
                {history.map((item, i) => (
                  <li
                    key={`${item.date || "day"}-${i}`}
                    className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 rounded-2xl border border-border bg-bg/40 px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="text-[13px] font-semibold text-primary">{fmtShortDate(item.date, tz)}</p>
                      <p className="mt-0.5 text-[11.5px] tabular-nums text-muted">
                        In {fmtTime(item.checkInAt, tz)} · Out {fmtTime(item.checkOutAt, tz)} · {fmtDuration(item.workedMinutes)}
                      </p>
                    </div>
                    <span className="flex items-center gap-1.5">
                      {item.method && <span className="chip">{titleCase(item.method)}</span>}
                      {item.status && (
                        <span className={`badge ${STATUS_STYLE[item.status.toLowerCase()] || "bg-light-blue text-royal-dark dark:text-royal"}`}>
                          {titleCase(item.status)}
                        </span>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
