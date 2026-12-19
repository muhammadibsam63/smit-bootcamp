"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Save, Users, CheckCircle2, AlertCircle, Search, ClipboardCheck, History, Building2 } from "lucide-react";
import { useToast } from "@/components/ui/Toast";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";

const STATUSES = [
  { key: "present", label: "Present", active: "bg-[#16A36A] text-white border-[#16A36A]", dot: "bg-[#16A36A]" },
  { key: "late", label: "Late", active: "bg-[#e3a94f] text-[#0B1F3A] border-[#e3a94f]", dot: "bg-[#e3a94f]" },
  { key: "absent", label: "Absent", active: "bg-[#c94747] text-white border-[#c94747]", dot: "bg-[#c94747]" },
  { key: "leave", label: "Leave", active: "bg-[#7c6bb8] text-white border-[#7c6bb8]", dot: "bg-[#7c6bb8]" },
  { key: "half_day", label: "Half day", active: "bg-[#0ea5a4] text-white border-[#0ea5a4]", dot: "bg-[#0ea5a4]" },
  { key: "pending", label: "Pending", active: "bg-slate-500 text-white border-slate-500", dot: "bg-slate-400" },
  { key: "holiday", label: "Holiday", active: "bg-slate-700 text-white border-slate-700", dot: "bg-slate-600" },
] as const;

type Row = {
  studentId: string; name: string; email: string; role: string;
  status: string; checkInTime: string; checkOutTime: string; selected: boolean;
  existing: any | null; reason: string;
};

function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function hhmmFrom(date?: string | null) {
  if (!date) return "";
  // Display in Asia/Karachi (UTC+5) as HH:MM
  try {
    return new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Karachi", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(date));
  } catch { return ""; }
}

export function ManualAttendance() {
  const toast = useToast();
  const [date, setDate] = useState(todayKey());
  const [bootcampId, setBootcampId] = useState("");
  const [batchId, setBatchId] = useState("");
  const [campusId, setCampusId] = useState("");
  const [bootcamps, setBootcamps] = useState<any[]>([]);
  const [batches, setBatches] = useState<any[]>([]);
  const [campuses, setCampuses] = useState<any[]>([]);
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [search, setSearch] = useState("");
  const [defaultReason, setDefaultReason] = useState("");
  const [error, setError] = useState("");
  const [reviewOpen, setReviewOpen] = useState(false);
  const [recentEvents, setRecentEvents] = useState<any[]>([]);

  useEffect(() => {
    Promise.all([
      fetch("/api/bootcamps", { credentials: "include" }).then((r) => r.json()),
      fetch("/api/batches", { credentials: "include" }).then((r) => r.json()),
      fetch("/api/campuses", { credentials: "include" }).then((r) => r.json()),
    ]).then(([b, ba, c]) => { setBootcamps(b.data?.items || []); setBatches(ba.data?.items || []); setCampuses(c.data?.items || []); }).catch(() => {});
  }, []);

  const loadRecent = useCallback(async () => {
    try {
      const res = await fetch(`/api/reports/attendance?type=manual&from=${date}&to=${date}&format=json`, { credentials: "include" });
      const json = await res.json();
      if (res.ok) setRecentEvents((json.data?.rows || []).slice(0, 12));
    } catch { /* ignore */ }
  }, [date]);
  useEffect(() => { loadRecent(); }, [loadRecent]);

  const filteredBatches = useMemo(
    () => (bootcampId ? batches.filter((b) => String(b.bootcampId?._id || b.bootcampId) === bootcampId) : batches),
    [batches, bootcampId]
  );

  const loadUsers = useCallback(async () => {
    setLoading(true); setError(""); setRows([]); setLoaded(false);
    try {
      let users: any[] = [];
      if (batchId) {
        const res = await fetch(`/api/enrollments?batchId=${batchId}`, { credentials: "include" });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || "Could not load batch users");
        users = (json.data?.items || []).map((e: any) => ({
          id: String(e.studentId?._id || e.studentId), name: e.studentId?.name || "Student", email: e.studentId?.email || "", role: "student",
        }));
      } else {
        const params = new URLSearchParams({ role: "student", status: "active", limit: "100" });
        const res = await fetch(`/api/users?${params.toString()}`, { credentials: "include" });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || "Could not load users");
        users = (json.data?.items || []).map((u: any) => ({ id: String(u._id), name: u.name, email: u.email, role: u.role }));
      }
      // Filter by campus if chosen (students list has campusId only when loaded from users; enrollments path skip).
      if (campusId && !batchId) {
        const usersRes = await fetch(`/api/users?role=student&status=active&limit=100`, { credentials: "include" }).then((r) => r.json());
        const map = new Map<string, string>((usersRes.data?.items || []).map((u: any) => [String(u._id), String(u.campusId?._id || u.campusId || "")]));
        users = users.filter((u) => map.get(u.id) === campusId);
      }

      const attParams = new URLSearchParams({ date });
      if (batchId) attParams.set("batchId", batchId);
      const attRes = await fetch(`/api/attendance?${attParams.toString()}`, { credentials: "include" });
      const attJson = await attRes.json().catch(() => ({}));
      if (!attRes.ok) throw new Error(attJson.error || "Could not load existing attendance. Nothing was changed.");
      const records: any[] = attJson.data?.items || [];
      const map = new Map(records.map((a: any) => [String(a.studentId?._id || a.studentId), a]));

      setRows(
        users.map((u) => {
          const rec = map.get(u.id) || null;
          return {
            studentId: u.id, name: u.name, email: u.email, role: u.role,
            status: rec?.status || "absent",
            checkInTime: hhmmFrom(rec?.checkInAt),
            checkOutTime: hhmmFrom(rec?.checkOutAt),
            selected: false, existing: rec, reason: "",
          };
        })
      );
      setLoaded(true);
    } catch (e: any) { setError(e.message); }
    setLoading(false);
  }, [date, batchId, campusId]);

  useEffect(() => { loadUsers(); }, [loadUsers]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.map((r, i) => ({ r, i })).filter(({ r }) => !q || r.name.toLowerCase().includes(q) || r.email.toLowerCase().includes(q));
  }, [rows, search]);

  const update = (index: number, patch: Partial<Row>) => setRows((prev) => prev.map((r, i) => (i === index ? { ...r, ...patch } : r)));
  const selectedRows = rows.filter((r) => r.selected);
  const targetIndexes = selectedRows.length > 0 ? rows.map((r, i) => (r.selected ? i : -1)).filter((i) => i >= 0) : rows.map((_, i) => i);
  const allSelected = rows.length > 0 && selectedRows.length === rows.length;

  const bulkSetStatus = (status: string) => {
    setRows((prev) => prev.map((r) => (targetIndexes.includes(prev.indexOf(r)) ? { ...r, status } : r)));
    toast.info(`Marked ${targetIndexes.length} record(s) as ${status.replace("_", " ")}. Review and save to apply.`);
  };

  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    rows.forEach((r) => { c[r.status] = (c[r.status] || 0) + 1; });
    return c;
  }, [rows]);
  const changedCount = rows.filter((r) => {
    const prevStatus = r.existing?.status || "none";
    return !r.existing || r.status !== prevStatus || hhmmFrom(r.existing?.checkInAt) !== r.checkInTime || hhmmFrom(r.existing?.checkOutAt) !== r.checkOutTime;
  }).length;

  const submit = async () => {
    // Only selected rows, or rows HR actually changed — never bulk-overwrite untouched records.
    const isChanged = (r: Row) => !r.existing ? r.status !== "absent" || !!r.checkInTime || !!r.checkOutTime
      : r.status !== r.existing.status || hhmmFrom(r.existing?.checkInAt) !== r.checkInTime || hhmmFrom(r.existing?.checkOutAt) !== r.checkOutTime;
    const payloadRows = selectedRows.length > 0 ? selectedRows : rows.filter(isChanged);
    if (payloadRows.length === 0) { toast.info("No changes to save. Select students or change a status first."); return; }
    const res = await fetch("/api/attendance/manual", {
      method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include",
      body: JSON.stringify({
        date, batchId: batchId || undefined,
        records: payloadRows.map((r) => ({
          userId: r.studentId, status: r.status,
          checkInTime: r.checkInTime || undefined, checkOutTime: r.checkOutTime || undefined,
          reason: (r.reason || defaultReason || "Manual HR attendance").trim(),
        })),
      }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || "Could not save attendance");
    const errs: any[] = json.data?.errors || [];
    if (errs.length > 0) toast.error(`${errs.length} record(s) failed: ${errs[0].error}`);
    toast.success(`Saved ${json.data?.updated ?? 0} record(s). Previous values were written to the audit history.`);
    setDefaultReason("");
    await loadUsers();
    await loadRecent();
  };

  return (
    <div className="space-y-6">
      <div className="card overflow-hidden">
        <div className="border-b border-border bg-light-blue/35 px-5 py-4 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="icon-tile h-10 w-10 rounded-xl"><ClipboardCheck className="h-5 w-5" /></span>
              <div>
                <h3 className="font-display text-[16px] font-bold text-primary">Manual Attendance — HR full control</h3>
                <p className="text-xs text-muted">Select date and batch, mark single or bulk statuses, add times and a reason. Every change is audited.</p>
              </div>
            </div>
            {rows.length > 0 && (
              <div className="flex flex-wrap gap-1.5 text-[11px] font-semibold">
                {STATUSES.map((s) => (
                  <span key={s.key} className="inline-flex items-center gap-1.5 rounded-full bg-card px-2.5 py-1 text-muted ring-1 ring-border"><span className={`h-1.5 w-1.5 rounded-full ${s.dot}`} />{s.label}: {counts[s.key] || 0}</span>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="space-y-4 p-5 sm:p-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="label" htmlFor="ma-date">1. Date</label>
              <input id="ma-date" type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="ma-campus"><Building2 className="mr-1 inline h-3.5 w-3.5" /> 2. Campus</label>
              <select id="ma-campus" className="input" value={campusId} onChange={(e) => setCampusId(e.target.value)}>
                <option value="">All campuses</option>
                {campuses.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="ma-bootcamp">3. Bootcamp</label>
              <select id="ma-bootcamp" className="input" value={bootcampId} onChange={(e) => { setBootcampId(e.target.value); setBatchId(""); }}>
                <option value="">All bootcamps</option>
                {bootcamps.map((b) => <option key={b._id} value={b._id}>{b.name}</option>)}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="ma-batch">4. Batch</label>
              <select id="ma-batch" className="input" value={batchId} onChange={(e) => setBatchId(e.target.value)}>
                <option value="">All active students</option>
                {filteredBatches.map((b) => <option key={b._id} value={b._id}>{b.name} ({b.code})</option>)}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-end gap-3">
            <div className="relative w-full sm:w-72">
              <label className="label" htmlFor="ma-search">Search students</label>
              <Search className="absolute bottom-3 left-3 h-4 w-4 text-muted" />
              <input id="ma-search" className="input pl-9" placeholder="Name or email…" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <div className="min-w-[220px] flex-1">
              <label className="label" htmlFor="ma-reason">Reason for change (saved with every record)</label>
              <input id="ma-reason" className="input" placeholder="e.g. Biometric device failure, verified by mentor" value={defaultReason} onChange={(e) => setDefaultReason(e.target.value)} />
            </div>
          </div>

          {error && <p role="alert" className="flex items-start gap-2 rounded-xl bg-[#c94747]/10 px-3.5 py-2.5 text-sm text-[#a83a3a]"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />{error}</p>}

          {loading ? (
            <div className="space-y-2">{[1, 2, 3, 4].map((i) => <div key={i} className="skeleton h-14" />)}</div>
          ) : rows.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted">
              <Users className="mx-auto mb-2 h-6 w-6 text-royal" />
              {loaded ? "No active students match these filters. Choose a different batch or enroll students first." : "Loading users…"}
            </div>
          ) : (
            <>
              {/* Bulk controls */}
              <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-border bg-bg/50 p-3">
                <label className="mr-1 inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-primary">
                  <input type="checkbox" className="accent-[#1769E0]" checked={allSelected} onChange={(e) => setRows((prev) => prev.map((r) => ({ ...r, selected: e.target.checked })))} />
                  Select all ({rows.length})
                </label>
                <span className="text-[11px] font-bold uppercase tracking-wide text-muted">Bulk set:</span>
                {STATUSES.map((s) => (
                  <button key={s.key} type="button" onClick={() => bulkSetStatus(s.key)} className="rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs font-semibold text-muted transition hover:bg-light-blue hover:text-primary">{s.label}</button>
                ))}
                <span className="ml-auto text-[11px] text-muted">{selectedRows.length > 0 ? `${selectedRows.length} selected` : "All rows will be submitted"}</span>
              </div>

              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th className="w-8"></th><th>Student</th><th>Status</th><th>Check-in</th><th>Check-out</th><th>Record</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map(({ r, i }) => (
                      <tr key={r.studentId} className={r.selected ? "bg-light-blue/35" : ""}>
                        <td>
                          <input type="checkbox" aria-label={`Select ${r.name}`} className="accent-[#1769E0]" checked={r.selected} onChange={(e) => update(i, { selected: e.target.checked })} />
                        </td>
                        <td>
                          <div className="flex items-center gap-3">
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-light-blue text-[11px] font-extrabold text-royal-dark">{r.name.split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase()}</span>
                            <div className="min-w-0"><p className="truncate font-semibold text-primary">{r.name}</p><p className="truncate text-xs text-muted">{r.email}</p></div>
                          </div>
                        </td>
                        <td>
                          <select aria-label={`Status for ${r.name}`} className="input min-w-[120px] py-1.5 text-xs font-semibold" value={r.status} onChange={(e) => update(i, { status: e.target.value })}>
                            {STATUSES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
                          </select>
                        </td>
                        <td>
                          <input type="time" aria-label={`Check-in time for ${r.name}`} className="input w-[112px] py-1.5 text-xs" value={r.checkInTime} onChange={(e) => update(i, { checkInTime: e.target.value })} />
                        </td>
                        <td>
                          <input type="time" aria-label={`Check-out time for ${r.name}`} className="input w-[112px] py-1.5 text-xs" value={r.checkOutTime} onChange={(e) => update(i, { checkOutTime: e.target.value })} />
                        </td>
                        <td className="whitespace-nowrap">
                          {r.existing ? <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#16A36A]"><CheckCircle2 className="h-3.5 w-3.5" /> Existing</span> : <span className="text-xs text-muted">New</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-muted">{changedCount} record(s) will change or be created · {targetIndexes.length} in this submission · submitting with {targetIndexes.length === rows.length ? "all rows" : `${selectedRows.length} selected rows`}</p>
                <button className="btn btn-primary" onClick={() => setReviewOpen(true)} disabled={rows.length === 0}>
                  <Save className="h-4 w-4" /> Review &amp; save attendance
                </button>
              </div>
            </>
          )}

          <AnimatePresence>
            {recentEvents.length > 0 && (
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="rounded-2xl border border-border bg-bg/40 p-4">
                <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-muted"><History className="h-3.5 w-3.5" /> Manual changes on {date}</p>
                <div className="mt-2 space-y-1.5">
                  {recentEvents.slice(0, 6).map((e, i) => (
                    <div key={i} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-card px-3 py-2 text-xs">
                      <span className="font-semibold text-primary">{e.name}</span>
                      <span className="text-muted">{e.previousStatus || "—"} → <strong className="text-primary">{e.newStatus}</strong>{e.reason ? ` · ${e.reason}` : ""} · by {e.changedBy || "HR"}</span>
                    </div>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      <ConfirmDialog
        open={reviewOpen}
        onClose={() => setReviewOpen(false)}
        onConfirm={submit}
        tone="primary"
        title="Confirm manual attendance"
        confirmLabel={`Save ${targetIndexes.length} record(s)`}
        description={
          <div className="space-y-2">
            <p>Review the changes before saving. Previous values are preserved in the attendance history and audit log.</p>
            <div className="flex flex-wrap gap-1.5">
              {STATUSES.filter((s) => counts[s.key]).map((s) => (
                <span key={s.key} className="chip"><span className={`h-1.5 w-1.5 rounded-full ${s.dot}`} />{s.label}: {counts[s.key]}</span>
              ))}
            </div>
            <p className="text-xs">Date: <strong className="text-primary">{date}</strong> · Records: <strong className="text-primary">{targetIndexes.length}</strong> · Source: <strong className="text-primary">Manual HR</strong></p>
          </div>
        }
      />
    </div>
  );
}
