"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Save, Users, CheckCircle2, AlertCircle, CalendarDays, Clock, ClipboardCheck, History } from "@/components/icons";
import { formatTime } from "@/lib/attendance";

const STATUSES = [
  { key: "present", label: "Present", chip: "bg-[#16A36A]/12 text-[#08745B] dark:text-[#B9E5D5]", dot: "bg-[#16A36A]", active: "bg-[#16A36A] text-white border-[#16A36A] shadow-sm" },
  { key: "late", label: "Late", chip: "bg-[#F5C45E]/20 text-[#96600F] dark:text-[#F8D488]", dot: "bg-[#F5C45E]", active: "bg-[#F5C45E] text-[#075B49] border-[#F5C45E] shadow-sm" },
  { key: "absent", label: "Absent", chip: "bg-[#DC4545]/12 text-[#B42323] dark:text-[#F3B4B4]", dot: "bg-[#DC4545]", active: "bg-[#DC4545] text-white border-[#DC4545] shadow-sm" },
  { key: "excused", label: "Excused", chip: "bg-[#0879D5]/15 text-[#065E9E] dark:text-[#BFE0F5]", dot: "bg-[#0879D5]", active: "bg-[#0879D5] text-white border-[#0879D5] shadow-sm" },
] as const;

function localDate() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function AttendanceManager() {
  const [batches, setBatches] = useState<any[]>([]);
  const [batchId, setBatchId] = useState("");
  const [date, setDate] = useState(localDate());
  const [rows, setRows] = useState<any[]>([]);
  const [loadingRows, setLoadingRows] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [recent, setRecent] = useState<any[]>([]);
  const [loadingRecent, setLoadingRecent] = useState(true);

  const loadRecent = useCallback(async () => {
    setLoadingRecent(true);
    try {
      const res = await fetch("/api/attendance", { credentials: "include" });
      const json = await res.json();
      if (res.ok) setRecent(json.data?.items || []);
    } catch { /* ignore */ }
    setLoadingRecent(false);
  }, []);

  useEffect(() => {
    fetch("/api/batches", { credentials: "include" }).then((r) => r.json()).then((j) => setBatches(j.data?.items || [])).catch(() => {});
    loadRecent();
  }, [loadRecent]);

  useEffect(() => {
    if (!batchId) { setRows([]); return; }
    let cancelled = false;
    setLoadingRows(true);
    Promise.all([
      fetch(`/api/enrollments?batchId=${batchId}`, { credentials: "include" }).then((r) => r.json()),
      fetch(`/api/attendance?batchId=${batchId}&date=${date}`, { credentials: "include" }).then((r) => r.json()),
    ]).then(([enr, att]) => {
      if (cancelled) return;
      const existing: any[] = att.data?.items || [];
      const map = new Map(existing.map((a: any) => [String(a.studentId?._id || a.studentId), a]));
      const list = (enr.data?.items || []).map((e: any) => {
        const sid = String(e.studentId?._id || e.studentId);
        const rec: any = map.get(sid);
        return { studentId: sid, name: e.studentId?.name || "Student", email: e.studentId?.email || "", status: rec?.status || "present", checkInAt: rec?.checkInAt || null, checkOutAt: rec?.checkOutAt || null };
      });
      setRows(list);
    }).catch(() => {}).finally(() => { if (!cancelled) setLoadingRows(false); });
    return () => { cancelled = true; };
  }, [batchId, date]);

  const counts = useMemo(() => {
    const c: Record<string, number> = { present: 0, absent: 0, late: 0, excused: 0 };
    rows.forEach((r) => { c[r.status] = (c[r.status] || 0) + 1; });
    return c;
  }, [rows]);

  const save = async () => {
    if (!batchId || rows.length === 0) return;
    setSaving(true); setMessage(null);
    try {
      const res = await fetch("/api/attendance", {
        method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include",
        body: JSON.stringify(rows.map((r) => ({ batchId, studentId: r.studentId, date, status: r.status }))),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save attendance");
      setMessage({ type: "ok", text: `Attendance saved for ${rows.length} student${rows.length === 1 ? "" : "s"}.` });
      await loadRecent();
    } catch (e: any) { setMessage({ type: "err", text: e.message || "Failed to save attendance" }); }
    setSaving(false);
  };

  return (
    <div className="space-y-6">
      <div className="card overflow-hidden">
        <div className="border-b border-border bg-light-blue/35 px-5 py-4 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="icon-tile h-10 w-10 rounded-xl"><ClipboardCheck className="h-5 w-5" /></span>
              <div>
                <h3 className="font-display text-[16px] font-bold text-primary">Mark attendance</h3>
                <p className="text-xs text-muted">Select a batch and date, then set each student&apos;s status.</p>
              </div>
            </div>
            {batchId && rows.length > 0 && (
              <div className="flex flex-wrap gap-1.5 text-[11.5px] font-semibold">
                {STATUSES.map((s) => (
                  <span key={s.key} className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 ${s.chip}`}><span className={`h-1.5 w-1.5 rounded-full ${s.dot}`} />{s.label}: {counts[s.key] || 0}</span>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="p-5 sm:p-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:max-w-2xl">
            <div>
              <label className="label" htmlFor="att-batch">Batch</label>
              <select id="att-batch" className="input" value={batchId} onChange={(e) => { setBatchId(e.target.value); setMessage(null); }}>
                <option value="">Select a batch</option>
                {batches.map((b) => <option key={b._id} value={b._id}>{b.name} ({b.code})</option>)}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="att-date">Date</label>
              <input id="att-date" className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
          </div>

          <AnimatePresence>
            {message && (
              <motion.div role={message.type === "err" ? "alert" : "status"} initial={{ opacity: 0, y: -6, height: 0 }} animate={{ opacity: 1, y: 0, height: "auto" }} exit={{ opacity: 0, y: -6, height: 0 }} transition={{ duration: 0.2 }} className="overflow-hidden">
                <div className={`mt-4 flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-sm ${message.type === "ok" ? "bg-[#16A36A]/10 text-[#08745B] dark:text-[#B9E5D5]" : "bg-[#DC4545]/10 text-[#B42323] dark:text-[#F3B4B4]"}`}>
                  {message.type === "ok" ? <CheckCircle2 className="h-4 w-4 shrink-0" /> : <AlertCircle className="h-4 w-4 shrink-0" />} {message.text}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {!batchId ? (
            <div className="mt-5 rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted">
              <Users className="mx-auto mb-2 h-6 w-6 text-royal" />
              {batches.length === 0 ? "No batches yet. Create a batch first." : "Select a batch to load its students."}
            </div>
          ) : loadingRows ? (
            <div className="mt-5 space-y-2">{[1, 2, 3].map((i) => <div key={i} className="skeleton h-14" />)}</div>
          ) : rows.length === 0 ? (
            <div className="mt-5 rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted">
              <Users className="mx-auto mb-2 h-6 w-6 text-royal" /> No students in this batch yet. Enroll students to mark attendance.
            </div>
          ) : (
            <>
              <div className="table-wrap mt-5">
                <table className="table">
                  <thead><tr><th>Student</th><th>Status</th><th>Check-in</th><th>Check-out</th></tr></thead>
                  <tbody>
                    {rows.map((r, i) => (
                      <tr key={r.studentId}>
                        <td>
                          <div className="flex items-center gap-3">
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-light-blue text-[11px] font-extrabold text-royal-dark dark:text-royal">{r.name.split(" ").map((w: string) => w[0]).slice(0, 2).join("").toUpperCase()}</span>
                            <div className="min-w-0"><p className="truncate font-semibold text-primary">{r.name}</p><p className="truncate text-xs text-muted">{r.email}</p></div>
                          </div>
                        </td>
                        <td>
                          <div className="flex flex-wrap gap-1.5" role="group" aria-label={`Attendance status for ${r.name}`}>
                            {STATUSES.map((s) => (
                              <button
                                key={s.key} type="button" onClick={() => { const c = [...rows]; c[i] = { ...c[i], status: s.key }; setRows(c); }}
                                className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition active:scale-95 ${r.status === s.key ? s.active : "border-border bg-card text-muted hover:bg-light-blue hover:text-primary"}`}
                                aria-pressed={r.status === s.key}
                              >{s.label}</button>
                            ))}
                          </div>
                        </td>
                        <td className="whitespace-nowrap text-sm tabular-nums text-muted">{formatTime(r.checkInAt)}</td>
                        <td className="whitespace-nowrap text-sm tabular-nums text-muted">{formatTime(r.checkOutAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <button onClick={save} disabled={saving} className="btn btn-primary mt-5">
                <Save className="h-4 w-4" /> {saving ? "Saving…" : `Save attendance (${rows.length})`}
              </button>
            </>
          )}
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-5 pb-0 pt-5 sm:px-6">
          <div className="flex items-center gap-2.5">
            <span className="icon-tile h-10 w-10 rounded-xl"><History className="h-5 w-5" /></span>
            <div>
              <h3 className="font-display text-[16px] font-bold text-primary">Recent records</h3>
              <p className="text-xs text-muted">Latest attendance entries with check-in and check-out times.</p>
            </div>
          </div>
        </div>
        <div className="p-5 sm:p-6">
          {loadingRecent ? <div className="skeleton h-40" /> : recent.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted">No attendance records yet. Records appear here after check-in or manual marking.</div>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>Date</th><th>Student</th><th>Batch</th><th>Status</th><th>Check-in</th><th>Check-out</th></tr></thead>
                <tbody>
                  {recent.slice(0, 50).map((a) => (
                    <tr key={a._id}>
                      <td className="whitespace-nowrap"><span className="flex items-center gap-1.5 text-muted"><CalendarDays className="h-3.5 w-3.5" />{new Date(a.date).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</span></td>
                      <td className="font-semibold text-primary">{a.studentId?.name || "—"}</td>
                      <td className="text-muted">{a.batchId?.name || "—"}</td>
                      <td>
                        {(() => { const s = STATUSES.find((x) => x.key === a.status); return <span className={`badge ${s?.chip || "bg-light-blue text-royal"}`}>{a.status}</span>; })()}
                      </td>
                      <td className="whitespace-nowrap tabular-nums text-muted"><span className="flex items-center gap-1"><Clock className="h-3.5 w-3.5" />{formatTime(a.checkInAt)}</span></td>
                      <td className="whitespace-nowrap tabular-nums text-muted">{formatTime(a.checkOutAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
