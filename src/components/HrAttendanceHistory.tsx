"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertCircle, Download, History, RefreshCw, Search, X } from "@/components/icons";

/**
 * Attendance History — recorded attendance rows from
 * GET /api/reports/attendance?from&to (rows: date, name, email, role, batch,
 * status, checkIn, checkOut, workedMinutes, method, markedBy, notes).
 * Date range is fetched from the server; search/role/batch/status filter
 * client-side over the fetched rows. CSV exports exactly what is shown.
 */

type Row = {
  date: string;
  name: string;
  email: string;
  role: string;
  batch: string;
  status: string;
  checkIn: string;
  checkOut: string;
  workedMinutes: number | string;
  method: string;
  markedBy: string;
  notes: string;
};

const PAGE_SIZE = 100;

function karachiToday() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Karachi" }).format(new Date());
}

function addDaysKey(key: string, delta: number) {
  const d = new Date(`${key}T12:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

function fmtDate(key: string) {
  const d = new Date(`${key}T12:00:00.000Z`);
  return Number.isNaN(d.getTime())
    ? key
    : d.toLocaleDateString("en-GB", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short", year: "numeric" });
}

function fmtWorked(v: number | string) {
  if (v === "" || v === null || v === undefined) return "—";
  const n = Number(v);
  if (Number.isNaN(n)) return String(v);
  const h = Math.floor(n / 60);
  const m = Math.round(n % 60);
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

const STATUS_TONES: Record<string, string> = {
  present: "bg-[#16A36A]/12 text-[#16A36A]",
  late: "bg-[#F5C45E]/20 text-[#96600F]",
  absent: "bg-[#DC4545]/12 text-[#DC4545]",
  leave: "bg-[#0879D5]/15 text-[#065E9E]",
  half_day: "bg-[#16A36A]/12 text-[#08745B]",
  excused: "bg-[#08745B]/12 text-[#075B49]",
  holiday: "bg-[#E7F4ED] text-[#075B49]",
  pending: "bg-[#F7F7F2] text-muted",
};

const ROLE_TONES: Record<string, string> = {
  student: "bg-[#08745B]/12 text-[#075B49]",
  staff: "bg-[#0879D5]/15 text-[#065E9E]",
  mentor: "bg-[#16A36A]/12 text-[#08745B]",
  hr: "bg-[#075B49]/10 text-[#075B49]",
};

function csvCell(v: unknown) {
  const s = v === null || v === undefined ? "" : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function downloadCsv(filename: string, headers: string[], rows: Record<string, unknown>[]) {
  const lines = [headers.join(","), ...rows.map((r) => headers.map((h) => csvCell(r[h])).join(","))];
  const blob = new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function HrAttendanceHistory({ refreshKey = 0 }: { refreshKey?: number }) {
  const today = karachiToday();
  const [from, setFrom] = useState(() => addDaysKey(today, -29));
  const [to, setTo] = useState(today);
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [role, setRole] = useState("all");
  const [batch, setBatch] = useState("all");
  const [status, setStatus] = useState("all");
  const [visible, setVisible] = useState(PAGE_SIZE);

  const load = useCallback(async () => {
    void refreshKey; // changing refreshKey re-runs this fetch
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ from, to });
      const res = await fetch(`/api/reports/attendance?${params.toString()}`, { credentials: "include" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.success === false) throw new Error(json.error || "Could not load attendance history.");
      setRows(Array.isArray(json.data?.rows) ? json.data.rows : []);
    } catch (e: any) {
      setError(e?.message || "Could not load attendance history.");
      setRows([]);
    } finally {
      setLoading(false);
    }
    // refreshKey forces a refetch after a QR confirm / correction review.
  }, [from, to, refreshKey]);

  useEffect(() => { void load(); }, [load]);

  const batches = useMemo(
    () => Array.from(new Set(rows.map((r) => r.batch).filter(Boolean))).sort(),
    [rows]
  );
  const statuses = useMemo(
    () => Array.from(new Set(rows.map((r) => r.status).filter(Boolean))).sort(),
    [rows]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (role !== "all" && r.role !== role) return false;
      if (batch !== "all" && r.batch !== batch) return false;
      if (status !== "all" && r.status !== status) return false;
      if (q && ![r.name, r.email, r.role, r.batch, r.status, r.method, r.markedBy]
        .some((v) => String(v || "").toLowerCase().includes(q))) return false;
      return true;
    });
  }, [rows, search, role, batch, status]);

  const hasFilters = search || role !== "all" || batch !== "all" || status !== "all";
  const clearFilters = () => { setSearch(""); setRole("all"); setBatch("all"); setStatus("all"); setVisible(PAGE_SIZE); };

  const exportCsv = () => {
    downloadCsv(
      `attendance-history-${from}-to-${to}.csv`,
      ["date", "name", "email", "role", "batch", "status", "checkIn", "checkOut", "workedMinutes", "method", "markedBy", "notes"],
      filtered as unknown as Record<string, unknown>[]
    );
  };

  return (
    <section className="card overflow-hidden" aria-label="Attendance history">
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-5 sm:px-6">
        <div className="flex items-center gap-2.5">
          <span className="icon-tile h-10 w-10 rounded-xl"><History className="h-5 w-5" /></span>
          <div>
            <h3 className="font-display text-[16px] font-bold text-primary">Attendance History</h3>
            <p className="text-xs text-muted">
              Recorded attendance for students, staff and mentors. Times are Asia/Karachi.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => void load()} className="btn btn-ghost btn-sm" aria-label="Refresh attendance history">
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "motion-safe:animate-spin" : ""}`} /> Refresh
          </button>
          <button
            type="button"
            onClick={exportCsv}
            disabled={loading || filtered.length === 0}
            className="btn btn-primary btn-sm disabled:opacity-50"
            aria-label={`Export ${filtered.length} filtered attendance rows as CSV`}
          >
            <Download className="h-3.5 w-3.5" /> Export CSV
          </button>
        </div>
      </div>

      {/* filters */}
      <div className="grid gap-2 px-5 pt-4 sm:grid-cols-2 sm:px-6 lg:grid-cols-[1.4fr_1fr_1fr_1fr_1fr_1fr]">
        <label className="relative block">
          <span className="sr-only">Search by name, email, batch or marked by</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            className="input !pl-9"
            placeholder="Search name, email, batch…"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setVisible(PAGE_SIZE); }}
          />
        </label>
        <label className="block">
          <span className="sr-only">Filter by role</span>
          <select className="input" value={role} onChange={(e) => { setRole(e.target.value); setVisible(PAGE_SIZE); }} aria-label="Filter by role">
            <option value="all">All roles</option>
            <option value="student">Students</option>
            <option value="staff">Staff</option>
            <option value="mentor">Mentors</option>
            <option value="hr">HR</option>
          </select>
        </label>
        <label className="block">
          <span className="sr-only">Filter by batch</span>
          <select className="input" value={batch} onChange={(e) => { setBatch(e.target.value); setVisible(PAGE_SIZE); }} aria-label="Filter by batch">
            <option value="all">All batches</option>
            {batches.map((b) => <option key={b} value={b}>{b}</option>)}
          </select>
        </label>
        <label className="block">
          <span className="sr-only">Filter by status</span>
          <select className="input capitalize" value={status} onChange={(e) => { setStatus(e.target.value); setVisible(PAGE_SIZE); }} aria-label="Filter by status">
            <option value="all">All statuses</option>
            {statuses.map((s) => <option key={s} value={s}>{s.replace(/_/g, " ")}</option>)}
          </select>
        </label>
        <label className="block">
          <span className="sr-only">From date</span>
          <input type="date" className="input" value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} aria-label="From date" />
        </label>
        <label className="block">
          <span className="sr-only">To date</span>
          <input type="date" className="input" value={to} min={from} max={today} onChange={(e) => e.target.value && setTo(e.target.value)} aria-label="To date" />
        </label>
      </div>

      <div className="flex flex-wrap items-center gap-2 px-5 pt-3 text-xs text-muted sm:px-6" role="status">
        {loading
          ? "Loading attendance records…"
          : `${filtered.length.toLocaleString()} of ${rows.length.toLocaleString()} records · ${fmtDate(from)} to ${fmtDate(to)}`}
        {hasFilters && !loading && (
          <button type="button" onClick={clearFilters} className="inline-flex items-center gap-1 font-semibold text-[#075B49] hover:underline">
            <X className="h-3.5 w-3.5" /> Clear filters
          </button>
        )}
      </div>

      <div className="p-5 pt-3 sm:p-6 sm:pt-3">
        {error ? (
          <div role="alert" className="flex flex-col items-center gap-3 rounded-2xl border border-[#DC4545]/25 bg-[#DC4545]/[0.06] px-4 py-8 text-center">
            <AlertCircle className="h-6 w-6 text-[#DC4545]" />
            <p className="max-w-md text-sm font-medium text-[#B42323]">{error}</p>
            <button type="button" onClick={() => void load()} className="btn btn-secondary btn-sm">
              <RefreshCw className="h-3.5 w-3.5" /> Try again
            </button>
          </div>
        ) : loading ? (
          <div className="space-y-2" aria-label="Loading attendance history">
            {[0, 1, 2, 3, 4, 5].map((i) => <div key={i} className="skeleton h-12 rounded-xl" />)}
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border p-10 text-center">
            <History className="mx-auto h-8 w-8 text-muted/50" />
            <p className="mt-2 text-sm font-semibold text-primary">No attendance records found</p>
            <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-muted">
              {rows.length === 0
                ? "Nothing was recorded in this date range yet. Confirmed QR scans and manual marks appear here."
                : "No records match these filters. Try a wider date range or clear the filters."}
            </p>
            {hasFilters && (
              <button type="button" onClick={clearFilters} className="btn btn-secondary btn-sm mt-4">Clear filters</button>
            )}
          </div>
        ) : (
          <>
            <div className="table-wrap border border-border">
              <table className="table">
                <thead>
                  <tr>
                    <th scope="col">Date</th>
                    <th scope="col">User</th>
                    <th scope="col">Role</th>
                    <th scope="col">Batch</th>
                    <th scope="col">Status</th>
                    <th scope="col">Check-in</th>
                    <th scope="col">Check-out</th>
                    <th scope="col">Worked</th>
                    <th scope="col">Method</th>
                    <th scope="col">Marked by</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.slice(0, visible).map((r, i) => (
                    <tr key={`${r.date}-${r.email || r.name}-${i}`}>
                      <td className="whitespace-nowrap font-medium text-primary">{fmtDate(r.date)}</td>
                      <td>
                        <p className="font-semibold text-primary">{r.name || "—"}</p>
                        {r.email && <p className="text-xs text-muted">{r.email}</p>}
                      </td>
                      <td><span className={`badge capitalize ${ROLE_TONES[r.role] || "bg-[#E7F4ED] text-[#075B49]"}`}>{r.role || "—"}</span></td>
                      <td className="text-muted">{r.batch || "—"}</td>
                      <td>
                        <span className={`badge capitalize ${STATUS_TONES[r.status] || "bg-[#F7F7F2] text-muted"}`}>
                          {(r.status || "—").replace(/_/g, " ")}
                        </span>
                      </td>
                      <td className="whitespace-nowrap font-medium text-primary">{r.checkIn || "—"}</td>
                      <td className="whitespace-nowrap font-medium text-primary">{r.checkOut || "—"}</td>
                      <td className="whitespace-nowrap text-muted">{fmtWorked(r.workedMinutes)}</td>
                      <td className="capitalize text-muted">{(r.method || "—").replace(/_/g, " ")}</td>
                      <td className="text-muted" title={r.notes || undefined}>{r.markedBy || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {visible < filtered.length && (
              <div className="mt-4 text-center">
                <button type="button" onClick={() => setVisible((v) => v + PAGE_SIZE)} className="btn btn-secondary btn-sm">
                  Show more ({(filtered.length - visible).toLocaleString()} remaining)
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}
