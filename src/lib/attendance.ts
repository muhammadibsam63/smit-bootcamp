export const DEFAULT_TZ = "Asia/Karachi";
export const DEFAULT_SHIFT_START = "17:00";
export const DEFAULT_SHIFT_END = "23:00";
export const DEFAULT_GRACE_MINUTES = 15;
export const DEFAULT_GEOFENCE_RADIUS = 150;
export const DEFAULT_MIN_WORKED_MINUTES = 120;

export function dayStart(input: Date | string): Date {
  const d = new Date(input);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

/** Calendar date (YYYY-MM-DD) of instant `input` in timezone `tz`. */
export function tzDateKey(input: Date | string = new Date(), tz: string = DEFAULT_TZ): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(input));
}

/** UTC midnight that represents the calendar day of `input` in timezone `tz`. */
export function dayStartInTz(input: Date | string = new Date(), tz: string = DEFAULT_TZ): Date {
  return new Date(`${tzDateKey(input, tz)}T00:00:00.000Z`);
}

export function todayStart(tz: string = DEFAULT_TZ): Date {
  return dayStartInTz(new Date(), tz);
}

export function dayKey(input: Date | string): string {
  return new Date(input).toISOString().slice(0, 10);
}

/** Minutes since midnight for `input` in timezone `tz`. */
export function minutesOfDayInTz(input: Date | string = new Date(), tz: string = DEFAULT_TZ): number {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(new Date(input));
  const h = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
  const m = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
  return h * 60 + m;
}

export function parseHHMM(value: string): number {
  const [h, m] = (value || "").split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function formatHHMM(value: string): string {
  const mins = parseHHMM(value);
  const h24 = Math.floor(mins / 60) % 24;
  const m = mins % 60;
  const ampm = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${ampm}`;
}

export function formatTime(input?: Date | string | null, tz: string = DEFAULT_TZ): string {
  if (!input) return "—";
  return new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hour12: true }).format(new Date(input));
}

export function formatTimeInZone(input: Date | string | null | undefined, tz: string = DEFAULT_TZ, opts?: Intl.DateTimeFormatOptions): string {
  if (!input) return "—";
  return new Intl.DateTimeFormat("en-GB", { timeZone: tz, ...opts }).format(new Date(input));
}

export function durationBetween(a?: Date | string | null, b?: Date | string | null): string {
  if (!a || !b) return "—";
  const ms = new Date(b).getTime() - new Date(a).getTime();
  if (ms < 0) return "—";
  const mins = Math.floor(ms / 60000);
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

export function formatMinutes(mins?: number | null): string {
  if (mins == null) return "—";
  const h = Math.floor(mins / 60);
  const m = Math.round(mins % 60);
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

/** Great-circle distance in meters between two WGS84 points. */
export function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const toRad = (v: number) => (v * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(a)));
}

export function isValidCoord(lat: unknown, lng: unknown): boolean {
  return typeof lat === "number" && typeof lng === "number" && Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && !(lat === 0 && lng === 0);
}

export function shiftInfo(now: Date, settings: { timezone?: string; shiftStart?: string; shiftEnd?: string; graceMinutes?: number }) {
  const tz = settings.timezone || DEFAULT_TZ;
  const start = settings.shiftStart || DEFAULT_SHIFT_START;
  const end = settings.shiftEnd || DEFAULT_SHIFT_END;
  const grace = settings.graceMinutes ?? DEFAULT_GRACE_MINUTES;
  const mins = minutesOfDayInTz(now, tz);
  const startM = parseHHMM(start);
  const endM = parseHHMM(end);
  const lateAfter = startM + grace;
  return {
    timezone: tz,
    start, end, grace,
    startLabel: formatHHMM(start),
    endLabel: formatHHMM(end),
    minutesNow: mins,
    isLate: mins > lateAfter,
    inShift: mins >= startM && mins <= endM,
  };
}
