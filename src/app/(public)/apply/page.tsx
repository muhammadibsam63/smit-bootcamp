"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, AlertCircle, ArrowLeft, Send } from "@/components/icons";

export default function Apply() {
  const [form, setForm] = useState({ applicantName: "", applicantEmail: "", applicantPhone: "", bootcampId: "" });
  const [bootcamps, setBootcamps] = useState<any[]>([]);
  const [result, setResult] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const pre = new URLSearchParams(window.location.search).get("bootcamp");
    if (pre) setForm((f) => ({ ...f, bootcampId: pre }));
    fetch("/api/bootcamps?status=published").then((r) => r.json()).then((j) => setBootcamps(j.data?.items || [])).catch(() => {});
  }, []);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true); setError("");
    try {
      const res = await fetch("/api/applications", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) });
      const json = await res.json();
      if (!res.ok) setError(json.error || "Failed to submit application");
      else setResult(json.data);
    } catch { setError("Network error. Please try again."); }
    setLoading(false);
  };
  return (
    <div className="hero-glow border-b border-border/60">
      <div className="container-page grid gap-10 py-14 md:grid-cols-5 md:py-20">
        <div className="md:col-span-2">
          <Link href="/" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-royal"><ArrowLeft className="h-4 w-4" /> Back to home</Link>
          <p className="mt-6 text-sm font-semibold uppercase tracking-wider text-royal">Admissions</p>
          <h1 className="mt-2 text-4xl font-extrabold tracking-tight text-primary">Apply Now</h1>
          <p className="mt-4 leading-relaxed text-muted">Fill in the form and our admissions team will review your application. You will get a reference number to track it.</p>
          <div className="mt-8 space-y-3">
            {["Free online application", "Review by the admissions team", "Interview and enrollment steps shared by email"].map((t) => (
              <p key={t} className="flex items-center gap-2 text-sm text-muted"><CheckCircle2 className="h-4 w-4 shrink-0 text-success" /> {t}</p>
            ))}
          </div>
        </div>
        <div className="md:col-span-3">
          {result ? (
            <div className="card p-8 text-center">
              <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300"><CheckCircle2 className="h-7 w-7" /></span>
              <h2 className="mt-4 text-2xl font-bold text-primary">Application submitted!</h2>
              <p className="mt-2 text-muted">Thank you, {result.applicantName}. Our team will contact you at {result.applicantEmail}.</p>
              <div className="mx-auto mt-5 inline-flex flex-col rounded-xl border border-border bg-bg px-6 py-3">
                <span className="text-xs uppercase tracking-wider text-muted">Reference number</span>
                <span className="mt-1 text-lg font-bold tracking-wide text-royal">{result.reference}</span>
              </div>
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                <Link href="/" className="btn btn-secondary">Back to home</Link>
                <button className="btn btn-primary" onClick={() => { setResult(null); setForm({ applicantName: "", applicantEmail: "", applicantPhone: "", bootcampId: "" }); }}>New application</button>
              </div>
            </div>
          ) : (
            <form className="card space-y-4 p-6 sm:p-8" onSubmit={submit}>
              <div>
                <label className="label" htmlFor="name">Full name</label>
                <input id="name" className="input" placeholder="Enter your full name" required value={form.applicantName} onChange={(e) => setForm({ ...form, applicantName: e.target.value })} />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="label" htmlFor="email">Email address</label>
                  <input id="email" className="input" placeholder="Enter your email address" type="email" required value={form.applicantEmail} onChange={(e) => setForm({ ...form, applicantEmail: e.target.value })} />
                </div>
                <div>
                  <label className="label" htmlFor="phone">Phone number</label>
                  <input id="phone" className="input" placeholder="+92 300 0000000" value={form.applicantPhone} onChange={(e) => setForm({ ...form, applicantPhone: e.target.value })} />
                </div>
              </div>
              <div>
                <label className="label" htmlFor="bootcamp">Preferred bootcamp</label>
                <select id="bootcamp" className="input" value={form.bootcampId} onChange={(e) => setForm({ ...form, bootcampId: e.target.value })}>
                  <option value="">Not sure yet — help me choose</option>
                  {bootcamps.map((b) => <option key={b._id} value={b._id}>{b.name}</option>)}
                </select>
              </div>
              {error && <div role="alert" className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300"><AlertCircle className="h-4 w-4" /> {error}</div>}
              <button className="btn btn-primary w-full py-3" disabled={loading}>{loading ? "Submitting..." : <>Submit Application <Send className="h-4 w-4" /></>}</button>
              <p className="text-center text-xs text-muted">By submitting, you agree to our <Link href="/terms" className="text-royal hover:underline">Terms</Link> and <Link href="/privacy" className="text-royal hover:underline">Privacy Policy</Link>.</p>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
