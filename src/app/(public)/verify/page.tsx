"use client";
import { useState } from "react";
import { ShieldCheck, BadgeCheck, XCircle, Search } from "@/components/icons";

export default function Verify() {
  const [id, setId] = useState("");
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const check = async (e: React.FormEvent) => {
    e.preventDefault(); setError(""); setResult(null); setLoading(true);
    try {
      const res = await fetch(`/api/certificates/verify/${encodeURIComponent(id.trim())}`);
      const json = await res.json();
      if (!res.ok) setError(json.error || "Certificate not found");
      else setResult(json.data);
    } catch { setError("Network error. Please try again."); }
    setLoading(false);
  };
  return (
    <div className="hero-glow border-b border-border/60">
      <div className="container-page max-w-2xl py-14 md:py-20">
        <div className="text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-royal to-accent text-white shadow-lg shadow-royal/25"><ShieldCheck className="h-7 w-7" /></span>
          <h1 className="mt-4 text-4xl font-extrabold tracking-tight text-primary">Verify a Certificate</h1>
          <p className="mt-3 text-muted">Enter the certificate ID to confirm that it was issued by SMIT BOOTCAMP.</p>
        </div>
        <form onSubmit={check} className="card mt-8 flex flex-col gap-3 p-5 sm:flex-row">
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input className="input pl-10" placeholder="Enter certificate ID" value={id} onChange={(e) => setId(e.target.value)} required aria-label="Certificate ID" />
          </div>
          <button className="btn btn-primary" disabled={loading}>{loading ? "Checking..." : "Verify"}</button>
        </form>
        {error && <div role="alert" className="mt-5 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300"><XCircle className="h-4 w-4" /> {error}</div>}
        {result && (
          <div className="card mt-5 p-6">
            <div className="flex items-center gap-3">
              <span className={`flex h-11 w-11 items-center justify-center rounded-xl ${result.revoked ? "bg-red-100 text-red-600 dark:bg-red-500/15 dark:text-red-300" : "bg-emerald-100 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300"}`}>{result.revoked ? <XCircle className="h-5 w-5" /> : <BadgeCheck className="h-5 w-5" />}</span>
              <div>
                <p className="font-bold text-primary">{result.title}</p>
                <p className={`text-sm font-semibold ${result.revoked ? "text-danger" : "text-success"}`}>{result.revoked ? "REVOKED" : "VALID CERTIFICATE"}</p>
              </div>
            </div>
            <dl className="mt-5 grid gap-3 border-t border-border pt-5 text-sm sm:grid-cols-2">
              <div><dt className="text-muted">Student</dt><dd className="font-medium text-primary">{result.studentName}</dd></div>
              <div><dt className="text-muted">Batch</dt><dd className="font-medium text-primary">{result.batch}</dd></div>
              <div><dt className="text-muted">Issued</dt><dd className="font-medium text-primary">{new Date(result.issuedAt).toLocaleDateString()}</dd></div>
              <div><dt className="text-muted">Certificate ID</dt><dd className="font-mono text-xs font-medium text-primary">{id}</dd></div>
            </dl>
          </div>
        )}
      </div>
    </div>
  );
}
