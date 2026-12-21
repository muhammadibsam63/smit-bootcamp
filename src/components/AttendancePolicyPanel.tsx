"use client";
import { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import { AnimatePresence } from "framer-motion";
import { Clock, MapPin, Save, ShieldCheck, Crosshair, Loader2, CheckCircle2, AlertCircle, Info } from "@/components/icons";

type Policy = {
  timezone: string; shiftStart: string; shiftEnd: string; graceMinutes: number; minWorkedMinutes: number; geofenceEnabled: boolean; enforceShiftWindow?: boolean; manualAttendanceEnabled?: boolean;
  campus: { name: string; city?: string; address?: string; latitude?: number | null; longitude?: number | null; geofenceRadiusMeters: number } | null;
};

export function AttendancePolicyPanel({ onSaved }: { onSaved?: () => void }) {
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({
    shiftStart: "17:00", shiftEnd: "23:00", graceMinutes: 15, minWorkedMinutes: 120, geofenceEnabled: false, enforceShiftWindow: false, manualAttendanceEnabled: true,
    name: "Main Campus", city: "", address: "", latitude: "", longitude: "", geofenceRadiusMeters: 150,
  });
  const [saving, setSaving] = useState(false);
  const [locating, setLocating] = useState(false);
  const [message, setMessage] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/attendance/settings", { credentials: "include" });
      const json = await res.json();
      const p: Policy | undefined = json.data?.policy;
      if (res.ok && p) {
        setForm({
          shiftStart: p.shiftStart, shiftEnd: p.shiftEnd, graceMinutes: p.graceMinutes, minWorkedMinutes: p.minWorkedMinutes ?? 120, geofenceEnabled: p.geofenceEnabled, enforceShiftWindow: !!p.enforceShiftWindow, manualAttendanceEnabled: p.manualAttendanceEnabled !== false,
          name: p.campus?.name || "Main Campus", city: p.campus?.city || "", address: p.campus?.address || "",
          latitude: p.campus?.latitude != null ? String(p.campus.latitude) : "", longitude: p.campus?.longitude != null ? String(p.campus.longitude) : "",
          geofenceRadiusMeters: p.campus?.geofenceRadiusMeters || 150,
        });
      }
    } catch { /* ignore */ }
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const useMyLocation = () => {
    setMessage(null);
    if (!navigator.geolocation) { setMessage({ type: "err", text: "This browser does not support location." }); return; }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setForm((f) => ({ ...f, latitude: pos.coords.latitude.toFixed(6), longitude: pos.coords.longitude.toFixed(6) }));
        setMessage({ type: "ok", text: `Location captured (±${Math.round(pos.coords.accuracy)} m). Review and save to use it as the campus point.` });
        setLocating(false);
      },
      (err) => {
        setMessage({ type: "err", text: err.code === 1 ? "Location permission was denied. Allow location access or enter coordinates manually." : "Could not get your location. Enter coordinates manually or try again." });
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
    );
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true); setMessage(null);
    const lat = form.latitude.trim() === "" ? null : Number(form.latitude);
    const lng = form.longitude.trim() === "" ? null : Number(form.longitude);
    try {
      const res = await fetch("/api/attendance/settings", {
        method: "PATCH", headers: { "Content-Type": "application/json" }, credentials: "include",
        body: JSON.stringify({
          shiftStart: form.shiftStart, shiftEnd: form.shiftEnd, graceMinutes: Number(form.graceMinutes), minWorkedMinutes: Number(form.minWorkedMinutes), geofenceEnabled: form.geofenceEnabled, enforceShiftWindow: form.enforceShiftWindow, manualAttendanceEnabled: form.manualAttendanceEnabled,
          campus: { name: form.name, city: form.city || undefined, address: form.address || undefined, latitude: lat, longitude: lng, geofenceRadiusMeters: Number(form.geofenceRadiusMeters) },
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not save policy");
      setMessage({ type: "ok", text: "Attendance policy saved. New check-ins use these settings." });
      onSaved?.();
    } catch (e: any) { setMessage({ type: "err", text: e.message || "Could not save policy" }); }
    setSaving(false);
  };

  if (loading) return <div className="card p-6"><div className="skeleton h-52" /></div>;

  return (
    <form onSubmit={save} className="card p-5 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="icon-tile h-10 w-10 rounded-xl"><Clock className="h-5 w-5" /></span>
          <div>
            <h3 className="font-display text-[16px] font-bold text-primary">Attendance Policy &amp; Campus GPS</h3>
            <p className="text-xs text-muted">HR only. One daily shift with optional campus geofence.</p>
          </div>
        </div>
        <span className="chip hidden sm:inline-flex"><ShieldCheck className="h-3 w-3" /> HR only</span>
      </div>

      <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label className="label" htmlFor="shift-start">Shift start</label>
          <input id="shift-start" type="time" className="input" required value={form.shiftStart} onChange={(e) => setForm({ ...form, shiftStart: e.target.value })} />
        </div>
        <div>
          <label className="label" htmlFor="shift-end">Shift end</label>
          <input id="shift-end" type="time" className="input" required value={form.shiftEnd} onChange={(e) => setForm({ ...form, shiftEnd: e.target.value })} />
        </div>
        <div>
          <label className="label" htmlFor="grace">Grace period (minutes)</label>
          <input id="grace" type="number" min={0} max={180} className="input" required value={form.graceMinutes} onChange={(e) => setForm({ ...form, graceMinutes: Number(e.target.value) })} />
        </div>
        <div>
          <label className="label" htmlFor="min-worked">Minimum working duration (minutes)</label>
          <input id="min-worked" type="number" min={0} max={720} className="input" required value={form.minWorkedMinutes} onChange={(e) => setForm({ ...form, minWorkedMinutes: Number(e.target.value) })} />
        </div>
      </div>
      <p className="mt-2 flex items-start gap-1.5 text-xs leading-relaxed text-muted"><Info className="mt-0.5 h-3.5 w-3.5 shrink-0" /> <span>Timezone is fixed to Asia/Karachi (PKT, UTC+5). Check-ins after shift start + grace are saved with the status <strong className="font-semibold text-primary">late</strong>. Checkout stays locked until the minimum working duration has passed since check-in. Overnight shifts (end earlier than start) are supported.</span></p>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-bg/40 px-4 py-3">
        <div>
          <p className="text-sm font-bold text-primary">Enforce shift window</p>
          <p className="text-xs text-muted">When on, QR and self check-in/out are accepted only from 30 minutes before shift start until 60 minutes after shift end.</p>
        </div>
        <button type="button" role="switch" aria-checked={!!form.enforceShiftWindow} onClick={() => setForm({ ...form, enforceShiftWindow: !form.enforceShiftWindow })} className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${form.enforceShiftWindow ? "bg-royal" : "bg-border"}`} aria-label="Toggle shift window enforcement">
          <motion.span layout transition={{ type: "spring", stiffness: 500, damping: 32 }} className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow ${form.enforceShiftWindow ? "left-6" : "left-1"}`} />
        </button>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-bg/40 px-4 py-3">
        <div>
          <p className="text-sm font-bold text-primary">Manual check-in alternative</p>
          <p className="text-xs text-muted">When on, students can also use the Check In / Check Out buttons on the attendance page. When off, only HR QR scans record attendance.</p>
        </div>
        <button type="button" role="switch" aria-checked={!!form.manualAttendanceEnabled} onClick={() => setForm({ ...form, manualAttendanceEnabled: !form.manualAttendanceEnabled })} className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${form.manualAttendanceEnabled ? "bg-royal" : "bg-border"}`} aria-label="Toggle manual check-in alternative">
          <motion.span layout transition={{ type: "spring", stiffness: 500, damping: 32 }} className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow ${form.manualAttendanceEnabled ? "left-6" : "left-1"}`} />
        </button>
      </div>

      <div className="my-6 divider-soft" />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="icon-tile h-10 w-10 rounded-xl"><MapPin className="h-5 w-5" /></span>
          <div>
            <p className="text-sm font-bold text-primary">Campus GPS verification</p>
            <p className="text-xs text-muted">When on, students must be inside the campus radius to check in or out.</p>
          </div>
        </div>
        <button type="button" role="switch" aria-checked={form.geofenceEnabled} onClick={() => setForm({ ...form, geofenceEnabled: !form.geofenceEnabled })} className={`relative h-7 w-12 rounded-full transition-colors ${form.geofenceEnabled ? "bg-royal" : "bg-border"}`} aria-label="Toggle campus GPS verification">
          <motion.span layout transition={{ type: "spring", stiffness: 500, damping: 32 }} className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow ${form.geofenceEnabled ? "left-6" : "left-1"}`} />
        </button>
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="campus-name">Campus name</label>
          <input id="campus-name" className="input" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        </div>
        <div>
          <label className="label" htmlFor="campus-city">City</label>
          <input id="campus-city" className="input" placeholder="e.g. Karachi" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
        </div>
        <div className="sm:col-span-2">
          <label className="label" htmlFor="campus-address">Address</label>
          <input id="campus-address" className="input" placeholder="Enter street address" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
        </div>
        <div>
          <label className="label" htmlFor="campus-lat">Latitude</label>
          <input id="campus-lat" className="input tabular-nums" inputMode="decimal" placeholder="e.g. 24.8607" value={form.latitude} onChange={(e) => setForm({ ...form, latitude: e.target.value })} />
        </div>
        <div>
          <label className="label" htmlFor="campus-lng">Longitude</label>
          <input id="campus-lng" className="input tabular-nums" inputMode="decimal" placeholder="e.g. 67.0011" value={form.longitude} onChange={(e) => setForm({ ...form, longitude: e.target.value })} />
        </div>
        <div>
          <label className="label" htmlFor="campus-radius">Geofence radius (metres)</label>
          <input id="campus-radius" type="number" min={20} max={5000} className="input" required value={form.geofenceRadiusMeters} onChange={(e) => setForm({ ...form, geofenceRadiusMeters: Number(e.target.value) })} />
        </div>
        <div className="flex items-end">
          <button type="button" onClick={useMyLocation} disabled={locating} className="btn btn-secondary w-full">
            {locating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Crosshair className="h-4 w-4" />} {locating ? "Getting location…" : "Use my current location"}
          </button>
        </div>
      </div>

      <div className="mt-4 flex items-start gap-2 rounded-xl bg-light-blue/60 px-3.5 py-2.5 text-xs leading-relaxed text-muted">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-royal" />
        <span>Location is requested only when a student presses Check In or Check Out. No continuous tracking runs. GPS evidence can be shared by another person, so it is not spoof-proof — use it as one signal, not the only one.</span>
      </div>

      <AnimatePresence>
        {message && (
          <motion.div role={message.type === "err" ? "alert" : "status"} initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className={`mt-4 flex items-start gap-2 rounded-xl px-3.5 py-2.5 text-sm ${message.type === "ok" ? "bg-[#16A36A]/10 text-[#08745B] dark:text-[#B9E5D5]" : "bg-[#DC4545]/10 text-[#B42323] dark:text-[#F3B4B4]"}`}>
            {message.type === "ok" ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> : <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />} <span>{message.text}</span>
          </motion.div>
        )}
      </AnimatePresence>

      <button type="submit" className="btn btn-primary mt-5" disabled={saving}>
        {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} {saving ? "Saving…" : "Save attendance policy"}
      </button>
    </form>
  );
}
