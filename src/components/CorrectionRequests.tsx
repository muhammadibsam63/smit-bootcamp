"use client";
import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, XCircle, Send, Loader2, Wrench, Clock, CalendarDays } from "@/components/icons";
import { formatTime } from "@/lib/attendance";

type Mode = "hr" | "self";
const KIND_LABEL: Record<string, string> = { missing_check_in: "Missing check-in", missing_check_out: "Missing check-out", time_correction: "Wrong time" };

/** Asia/Karachi is UTC+5 all year (no daylight saving). */
function karachiIso(date: string, time: string) {
  if (!date || !time) return undefined;
  return `${date}T${time}:00+05:00`;
}

export function CorrectionRequests({ mode, onReviewed }: { mode: Mode; onReviewed?: () => void }) {
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [form, setForm] = useState({ date: "", kind: "time_correction", checkIn: "", checkOut: "", reason: "" });
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/attendance/corrections", { credentials: "include" });
      const json = await res.json();
      if (res.ok) setItems(json.data?.items || []);
    } catch { /* ignore */ }
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const review = async (id: string, status: "approved" | "rejected") => {
    setBusyId(id); setError(""); setMessage("");
    try {
      const res = await fetch(`/api/attendance/corrections/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify({ status }) });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not review request");
      setMessage(status === "approved" ? "Request approved. The attendance record was updated." : "Request rejected.");
      await load();
      onReviewed?.();
    } catch (e: any) { setError(e.message || "Could not review request"); }
    setBusyId("");
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(""); setMessage("");
    const checkInIso = karachiIso(form.date, form.checkIn);
    const checkOutIso = karachiIso(form.date, form.checkOut);
    if (!checkInIso && !checkOutIso) { setError("Enter a corrected check-in time, check-out time, or both."); return; }
    setSubmitting(true);
    try {
      const res = await fetch("/api/attendance/corrections", {
        method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include",
        body: JSON.stringify({ date: form.date, kind: form.kind, requestedCheckInAt: checkInIso, requestedCheckOutAt: checkOutIso, reason: form.reason }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not send request");
      setMessage("Correction request sent to HR.");
      setForm({ date: "", kind: "time_correction", checkIn: "", checkOut: "", reason: "" });
      await load();
    } catch (e: any) { setError(e.message || "Could not send request"); }
    setSubmitting(false);
  };

  return (
    <div className="space-y-4">
      {mode === "self" && (
        <form onSubmit={submit} className="rounded-2xl border border-border bg-bg/50 p-4 sm:p-5">
          <p className="flex items-center gap-2 text-sm font-bold text-primary"><Wrench className="h-4 w-4 text-royal" /> Request a correction</p>
          <p className="mt-1 text-xs leading-relaxed text-muted">Forgot to check in or out, or a time is wrong? Send the correct times to HR for review.</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div><label className="label" htmlFor="corr-date">Date</label><input id="corr-date" type="date" className="input" required value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></div>
            <div><label className="label" htmlFor="corr-kind">Issue</label>
              <select id="corr-kind" className="input" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>
                <option value="time_correction">Wrong time</option>
                <option value="missing_check_in">Missing check-in</option>
                <option value="missing_check_out">Missing check-out</option>
              </select>
            </div>
            <div><label className="label" htmlFor="corr-in">Correct check-in</label><input id="corr-in" type="time" className="input" value={form.checkIn} onChange={(e) => setForm({ ...form, checkIn: e.target.value })} /></div>
            <div><label className="label" htmlFor="corr-out">Correct check-out</label><input id="corr-out" type="time" className="input" value={form.checkOut} onChange={(e) => setForm({ ...form, checkOut: e.target.value })} /></div>
          </div>
          <div className="mt-3">
            <label className="label" htmlFor="corr-reason">Reason</label>
            <textarea id="corr-reason" className="input min-h-[70px]" required minLength={5} maxLength={500} placeholder="Explain briefly what happened…" value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} />
          </div>
          <button className="btn btn-primary btn-sm mt-3" disabled={submitting}>
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} {submitting ? "Sending…" : "Send request"}
          </button>
        </form>
      )}

      <AnimatePresence>
        {(error || message) && (
          <motion.div role={error ? "alert" : "status"} initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className={`flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-sm ${error ? "bg-[#DC4545]/10 text-[#B42323] dark:text-[#F3B4B4]" : "bg-[#16A36A]/10 text-[#08745B] dark:text-[#B9E5D5]"}`}>
            {error ? <XCircle className="h-4 w-4 shrink-0" /> : <CheckCircle2 className="h-4 w-4 shrink-0" />} {error || message}
          </motion.div>
        )}
      </AnimatePresence>

      {loading ? (
        <div className="skeleton h-24" />
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border p-6 text-center text-sm text-muted">
          {mode === "hr" ? "No correction requests yet." : "You have not sent any correction requests yet."}
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((c) => (
            <motion.div key={c._id} layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="rounded-2xl border border-border bg-card p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    {mode === "hr" && <span className="text-sm font-bold text-primary">{c.userId?.name || "User"} <span className="font-normal text-muted">· {c.userId?.email}</span></span>}
                    <span className="chip"><CalendarDays className="h-3 w-3" /> {new Date(c.date).toISOString().slice(0, 10)}</span>
                    <span className="chip">{KIND_LABEL[c.kind] || "Correction"}</span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
                    {c.requestedCheckInAt && <span className="inline-flex items-center gap-1.5"><Clock className="h-3.5 w-3.5" /> Check-in: <strong className="font-semibold text-primary">{formatTime(c.requestedCheckInAt)}</strong></span>}
                    {c.requestedCheckOutAt && <span className="inline-flex items-center gap-1.5"><Clock className="h-3.5 w-3.5" /> Check-out: <strong className="font-semibold text-primary">{formatTime(c.requestedCheckOutAt)}</strong></span>}
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-primary/90">{c.reason}</p>
                  {c.reviewNote && <p className="mt-1 text-xs text-muted">HR note: {c.reviewNote}</p>}
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {c.status === "pending" && mode === "hr" ? (
                    <>
                      <button onClick={() => review(c._id, "approved")} disabled={busyId === c._id} className="btn btn-primary btn-sm">{busyId === c._id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />} Approve</button>
                      <button onClick={() => review(c._id, "rejected")} disabled={busyId === c._id} className="btn btn-secondary btn-sm"><XCircle className="h-3.5 w-3.5" /> Reject</button>
                    </>
                  ) : (
                    <span className={`badge ${c.status === "approved" ? "bg-[#16A36A]/12 text-[#08745B] dark:text-[#B9E5D5]" : c.status === "rejected" ? "bg-[#DC4545]/12 text-[#B42323] dark:text-[#F3B4B4]" : "bg-[#F5C45E]/20 text-[#96600F] dark:text-[#F8D488]"}`}>{c.status}</span>
                  )}
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      )}
    </div>
  );
}
