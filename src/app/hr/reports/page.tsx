"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { BarChart3, Download, Printer, Filter, RefreshCw, FileSpreadsheet, AlertCircle, Loader2 } from "@/components/icons";
import { Badge } from "@/components/ui/Badge";
import { useToast } from "@/components/ui/Toast";

const REPORT_TYPES = [
  { key: "attendance", label: "All attendance" },
  { key: "daily", label: "Daily report" },
  { key: "weekly", label: "Weekly report" },
  { key: "monthly", label: "Monthly report" },
  { key: "batch", label: "Batch report" },
  { key: "bootcamp", label: "Bootcamp report" },
  { key: "staff", label: "Staff attendance" },
  { key: "mentor", label: "Mentor attendance" },
  { key: "late", label: "Late arrivals" },
  { key: "leave", label: "Leave report" },
  { key: "corrections", label: "Correction report" },
  { key: "manual", label: "Manual modifications" },
];

function dateKey(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export default function ReportsPage() {
  const toast = useToast();
  const today = dateKey(new Date());
  const [type, setType] = useState("attendance");
  const [from, setFrom] = useState(() => { const d = new Date(); d.setDate(d.getDate() - 29); return dateKey(d); });
  const [to, setTo] = useState(today);
  const [role, setRole] = useState("");
  const [batchId, setBatchId] = useState("");
  const [status, setStatus] = useState("");
  const [q, setQ] = useState("");
  const [batches, setBatches] = useState<any[]>([]);
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/batches", { credentials: "include" }).then((r) => r.json()).then((j) => setBatches(j.data?.items || [])).catch(() => {});
  }, []);

  const params = useMemo(() => {
    const p = new URLSearchParams({ type, from, to });
    if (role) p.set("role", role);
    if (batchId) p.set("batchId", batchId);
    if (status) p.set("status", status);
    if (q.trim()) p.set("q", q.trim());
    return p;
  }, [type, from, to, role, batchId, status, q]);

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const p = new URLSearchParams(params);
      p.set("format", "json");
      const res = await fetch(`/api/reports/attendance?${p.toString()}`, { credentials: "include" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not load report");
      setData(json.data);
    } catch (e: any) { setError(e.message); }
    setLoading(false);
  }, [params]);

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  const exportCsv = async () => {
    setExporting(true); setError("");
    try {
      const p = new URLSearchParams(params);
      p.set("format", "csv");
      const res = await fetch(`/api/reports/attendance?${p.toString()}`, { credentials: "include" });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j.error || "Export failed");
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${type}-attendance-${from}-to-${to}.csv`;
      document.body.appendChild(a); a.click(); a.remove();
      URL.revokeObjectURL(url);
      toast.success("CSV report downloaded. The export was recorded in the audit log.");
    } catch (e: any) { toast.error(e.message); }
    setExporting(false);
  };

  const columns = useMemo(() => (data?.rows?.length ? Object.keys(data.rows[0]) : []), [data]);
  const statusTotals: Record<string, number> = data?.statusTotals || {};

  return (
    <div className="space-y-6 print:space-y-3">
      <div className="relative overflow-hidden rounded-[1.75rem] bg-gradient-to-br from-[#075B49] via-[#075B49] to-[#08745B] p-6 text-white shadow-[0_30px_70px_-30px_rgba(0,61,50,0.7)] sm:p-8 print:hidden">
        <div className="pointer-events-none absolute inset-0 bg-grid opacity-15" aria-hidden="true" />
        <div className="relative flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-3 py-1 text-xs font-semibold text-white/90 backdrop-blur"><BarChart3 className="h-3.5 w-3.5" /> Reporting</span>
            <h2 className="mt-3 font-display text-[1.9rem] font-extrabold tracking-[-0.03em] sm:text-[2.4rem]">Attendance reports</h2>
            <p className="mt-2 max-w-2xl text-sm text-white/80">Daily, weekly, monthly, batch, role and correction reports from real database records. Download CSV or print / save as PDF.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button onClick={exportCsv} disabled={exporting} className="btn btn-white btn-sm">{exporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} Download CSV</button>
            <button onClick={() => window.print()} className="btn btn-outline-light btn-sm"><Printer className="h-4 w-4" /> Print / PDF</button>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="card p-4 sm:p-5 print:hidden">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.12em] text-muted"><Filter className="h-3.5 w-3.5" /> Filters</div>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="label" htmlFor="rp-type">Report type</label>
            <select id="rp-type" className="input" value={type} onChange={(e) => setType(e.target.value)}>
              {REPORT_TYPES.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="rp-from">From</label>
            <input id="rp-from" type="date" className="input" value={from} onChange={(e) => setFrom(e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="rp-to">To</label>
            <input id="rp-to" type="date" className="input" value={to} onChange={(e) => setTo(e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="rp-role">Role</label>
            <select id="rp-role" className="input" value={role} onChange={(e) => setRole(e.target.value)}>
              <option value="">All roles</option>
              <option value="student">Students</option>
              <option value="staff">Staff</option>
              <option value="mentor">Mentors</option>
              <option value="hr">HR</option>
            </select>
          </div>
          <div>
            <label className="label" htmlFor="rp-batch">Batch</label>
            <select id="rp-batch" className="input" value={batchId} onChange={(e) => setBatchId(e.target.value)}>
              <option value="">All batches</option>
              {batches.map((b) => <option key={b._id} value={b._id}>{b.name} ({b.code})</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="rp-status">Status</label>
            <select id="rp-status" className="input" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">Any status</option>
              {["present", "late", "absent", "leave", "half_day", "pending", "holiday"].map((s) => <option key={s} value={s}>{s.replace("_", " ")}</option>)}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="label" htmlFor="rp-q">Search in results</label>
            <input id="rp-q" className="input" placeholder="Name, email, batch…" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
        </div>
        <button onClick={load} className="btn btn-secondary btn-sm mt-3" type="button"><RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh report</button>
      </div>

      {error && <p role="alert" className="flex items-center gap-2 rounded-xl bg-[#DC4545]/10 px-4 py-3 text-sm text-[#B42323]"><AlertCircle className="h-4 w-4" />{error}</p>}

      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-border px-5 py-4 sm:px-6">
          <div>
            <h3 className="font-display text-[16px] font-bold text-primary">{data?.label || "Report"}</h3>
            <p className="text-xs text-muted">{data?.from} → {data?.to} · {data?.total ?? 0} row(s) · real database records</p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {Object.entries(statusTotals).map(([k, v]) => <Badge key={k} status={k}>{k.replace("_", " ")}: {v}</Badge>)}
          </div>
        </div>
        <div className="p-4 sm:p-5">
          {loading ? (
            <div className="space-y-2">{[1, 2, 3, 4, 5].map((i) => <div key={i} className="skeleton h-10" />)}</div>
          ) : !data || data.rows.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border p-10 text-center">
              <FileSpreadsheet className="h-8 w-8 text-royal/60" />
              <p className="mt-2 font-semibold text-primary">No records in this report</p>
              <p className="mt-1 text-sm text-muted">Change the date range, filters or report type.</p>
            </div>
          ) : (
            <div className="table-wrap max-h-[36rem] overflow-y-auto">
              <table className="table">
                <thead className="sticky top-0 z-10">
                  <tr>{columns.map((c) => <th key={c}>{c.replace(/([A-Z])/g, " $1").replace(/^./, (s) => s.toUpperCase())}</th>)}</tr>
                </thead>
                <tbody>
                  {data.rows.map((r: any, i: number) => (
                    <tr key={i}>
                      {columns.map((c) => (
                        <td key={c} className={c === "name" ? "font-semibold text-primary" : "text-muted"}>{r[c] === "" || r[c] === null || r[c] === undefined ? "—" : String(r[c])}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
      <p className="text-center text-[11px] text-muted print:block">SMIT BOOTCAMP · Learn · Build · Innovate — generated from live database records. Print layout uses your browser&apos;s Save as PDF option.</p>
    </div>
  );
}
