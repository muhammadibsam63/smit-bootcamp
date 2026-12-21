"use client";
import { useCallback, useEffect, useState } from "react";
import { ShieldCheck, ShieldAlert, Search, RefreshCw, Link2 } from "@/components/icons";
import { Badge } from "@/components/ui/Badge";

function fmt(d: string) {
  return new Date(d).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

export default function AuditPage() {
  const [items, setItems] = useState<any[]>([]);
  const [chain, setChain] = useState<any>(null);
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const params = new URLSearchParams({ limit: "300" });
      if (q.trim()) params.set("q", q.trim());
      const res = await fetch(`/api/audit-logs?${params.toString()}`, { credentials: "include" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not load audit logs");
      setItems(json.data?.items || []);
      setChain(json.data?.chain || null);
    } catch (e: any) { setError(e.message); }
    setLoading(false);
  }, [q]);

  useEffect(() => {
    const t = setTimeout(load, 300);
    return () => clearTimeout(t);
  }, [load]);

  return (
    <div className="space-y-6">
      <div className="relative overflow-hidden rounded-[1.75rem] bg-gradient-to-br from-[#075B49] via-[#075B49] to-[#08745B] p-6 text-white shadow-[0_30px_70px_-30px_rgba(0,61,50,0.7)] sm:p-8">
        <div className="pointer-events-none absolute inset-0 bg-grid opacity-15" aria-hidden="true" />
        <div className="relative">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-3 py-1 text-xs font-semibold text-white/90 backdrop-blur"><ShieldCheck className="h-3.5 w-3.5" /> Tamper-evident audit trail</span>
          <h2 className="mt-3 font-display text-[1.9rem] font-extrabold tracking-[-0.03em] sm:text-[2.4rem]">Audit Logs</h2>
          <p className="mt-2 max-w-2xl text-sm text-white/80">Append-only history of security and HR actions. Each entry stores the previous hash and its own SHA-256 hash.</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className={`inline-flex items-center gap-2 rounded-2xl border px-4 py-2.5 text-sm font-semibold ${chain?.valid === false ? "border-[#DC4545]/30 bg-[#DC4545]/8 text-[#B42323]" : chain ? "border-[#16A36A]/30 bg-[#16A36A]/8 text-[#16A36A]" : "border-border bg-surface text-muted"}`}>
          {chain?.valid === false ? <ShieldAlert className="h-4 w-4" /> : <Link2 className="h-4 w-4" />}
          {!chain ? (loading ? "Verifying hash chain…" : "Chain status unavailable") : chain.valid === false ? `Chain broken at seq ${chain.seq ?? "?"}` : `Hash chain intact · ${chain.checked ?? 0} entries verified`}
        </div>
        <div className="relative w-full sm:w-80">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input className="input pl-9" placeholder="Search action, target or id…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search audit logs" />
        </div>
      </div>

      {error && <p role="alert" className="rounded-xl bg-[#DC4545]/10 px-4 py-3 text-sm text-[#B42323]">{error}</p>}

      <div className="card overflow-hidden">
        <div className="flex items-center justify-between border-b border-border px-5 py-4 sm:px-6">
          <div>
            <h3 className="font-display text-[16px] font-bold text-primary">Recorded events</h3>
            <p className="text-xs text-muted">Latest {items.length} entries. Passwords, OTPs, session tokens and raw QR payloads are never logged.</p>
          </div>
          <button onClick={load} className="btn btn-secondary btn-sm"><RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh</button>
        </div>
        <div className="p-4 sm:p-5">
          {loading && items.length === 0 ? <div className="space-y-2">{[1, 2, 3, 4, 5].map((i) => <div key={i} className="skeleton h-12" />)}</div> :
            items.length === 0 ? <p className="py-10 text-center text-sm text-muted">No audit entries match your search.</p> : (
              <div className="table-wrap">
                <table className="table">
                  <thead><tr><th>Seq</th><th>Action</th><th>Target</th><th>Actor</th><th>Source</th><th>Time</th><th>Hash</th></tr></thead>
                  <tbody>
                    {items.map((l) => (
                      <tr key={l._id}>
                        <td className="font-mono text-xs text-muted">{l.seq ?? "—"}</td>
                        <td><Badge status={l.action.includes("failed") || l.action.includes("deleted") || l.action.includes("suspended") ? "suspended" : l.action.includes("created") || l.action.includes("activated") || l.action.includes("approved") ? "active" : "pending"}>{l.action.replace(/_/g, " ")}</Badge></td>
                        <td className="text-xs text-muted">{l.targetType || "—"} <span className="font-mono">{l.targetId ? String(l.targetId).slice(0, 10) : ""}</span></td>
                        <td className="text-xs font-medium text-primary">{l.actorId?.name || l.actorRole || "system"}</td>
                        <td className="text-xs text-muted">{l.sourceModule || "—"}</td>
                        <td className="whitespace-nowrap text-xs text-muted">{fmt(l.createdAt)}</td>
                        <td className="font-mono text-[10px] text-muted" title={l.hash || ""}>{l.hash ? `${l.hash.slice(0, 10)}…` : "—"}</td>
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
