"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { LifeBuoy, Send, Loader2, CheckCircle2, AlertCircle, MessageSquare, Clock, ArrowRight, Wrench, ShieldQuestion } from "@/components/icons";

const STATUS_STYLE: Record<string, string> = {
  open: "bg-[#F5C45E]/20 text-[#96600F] dark:text-[#F8D488]",
  in_progress: "bg-light-blue text-royal-dark dark:text-royal",
  resolved: "bg-[#16A36A]/12 text-[#08745B] dark:text-[#B9E5D5]",
  closed: "bg-border text-muted",
};
const STATUS_LABEL: Record<string, string> = { open: "Open", in_progress: "In progress", resolved: "Resolved", closed: "Closed" };
const PRIORITY_STYLE: Record<string, string> = { high: "bg-[#DC4545]/12 text-[#B42323] dark:text-[#F3B4B4]", medium: "bg-[#F5C45E]/20 text-[#96600F] dark:text-[#F8D488]", low: "bg-light-blue text-royal-dark dark:text-royal" };

export default function StudentHelp() {
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({ subject: "", body: "", priority: "medium" });
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/support-tickets", { credentials: "include" });
      const json = await res.json();
      if (res.ok) setItems(json.data?.items || []);
    } catch { /* ignore */ }
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true); setMessage(null);
    try {
      const res = await fetch("/api/support-tickets", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify(form) });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not send your request");
      setMessage({ type: "ok", text: "Request sent. The support team will review it and update the status here." });
      setForm({ subject: "", body: "", priority: "medium" });
      await load();
    } catch (err: any) { setMessage({ type: "err", text: err.message || "Could not send your request" }); }
    setSubmitting(false);
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="eyebrow"><LifeBuoy className="h-3.5 w-3.5" /> Support</p>
        <h2 className="mt-1.5 font-display text-[1.7rem] font-extrabold tracking-[-0.03em] text-primary">Help &amp; Support</h2>
        <p className="mt-1.5 text-sm text-muted">Send a request to the support team and follow its status. You can also find quick answers below.</p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[0.95fr_1.05fr]">
        {/* New ticket */}
        <form onSubmit={submit} className="card space-y-4 p-5 sm:p-6">
          <div className="flex items-center gap-2.5">
            <span className="icon-tile h-10 w-10 rounded-xl"><MessageSquare className="h-5 w-5" /></span>
            <div>
              <h3 className="font-display text-[16px] font-bold text-primary">New support request</h3>
              <p className="text-xs text-muted">Describe the issue clearly so we can help faster.</p>
            </div>
          </div>
          <div>
            <label className="label" htmlFor="ticket-subject">Subject</label>
            <input id="ticket-subject" className="input" required minLength={2} placeholder="e.g. Cannot see my assignment" value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} />
          </div>
          <div>
            <label className="label" htmlFor="ticket-priority">Priority</label>
            <div className="grid grid-cols-3 gap-2">
              {[{ k: "low", l: "Low" }, { k: "medium", l: "Medium" }, { k: "high", l: "High" }].map((p) => (
                <button key={p.k} type="button" onClick={() => setForm({ ...form, priority: p.k })} aria-pressed={form.priority === p.k} className={`rounded-xl border px-3 py-2 text-sm font-semibold transition ${form.priority === p.k ? "border-royal bg-light-blue text-royal-dark dark:text-royal" : "border-border text-muted hover:bg-light-blue/50"}`}>{p.l}</button>
              ))}
            </div>
          </div>
          <div>
            <label className="label" htmlFor="ticket-body">Message</label>
            <textarea id="ticket-body" className="input min-h-[120px]" required minLength={2} placeholder="Tell us what happened, and when…" value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} />
          </div>
          <AnimatePresence>
            {message && (
              <motion.div role={message.type === "err" ? "alert" : "status"} initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className={`flex items-start gap-2 rounded-xl px-3.5 py-2.5 text-sm ${message.type === "ok" ? "bg-[#16A36A]/10 text-[#08745B] dark:text-[#B9E5D5]" : "bg-[#DC4545]/10 text-[#B42323] dark:text-[#F3B4B4]"}`}>
                {message.type === "ok" ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> : <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />} <span>{message.text}</span>
              </motion.div>
            )}
          </AnimatePresence>
          <button type="submit" className="btn btn-primary w-full" disabled={submitting}>
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} {submitting ? "Sending…" : "Send request"}
          </button>
        </form>

        {/* Tickets */}
        <div className="space-y-4">
          <div className="card p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="icon-tile h-10 w-10 rounded-xl"><Clock className="h-5 w-5" /></span>
                <div>
                  <h3 className="font-display text-[16px] font-bold text-primary">My requests</h3>
                  <p className="text-xs text-muted">{items.length} request{items.length === 1 ? "" : "s"} · status updates from support</p>
                </div>
              </div>
            </div>
            {loading ? (
              <div className="mt-4 skeleton h-24" />
            ) : items.length === 0 ? (
              <p className="mt-4 rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted">No support requests yet. Use the form to send one.</p>
            ) : (
              <div className="mt-4 space-y-3">
                {items.map((t) => (
                  <motion.div key={t._id} layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="rounded-2xl border border-border bg-bg/40 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <p className="text-sm font-bold text-primary">{t.subject}</p>
                      <div className="flex gap-1.5">
                        <span className={`badge ${PRIORITY_STYLE[t.priority] || PRIORITY_STYLE.medium}`}>{t.priority || "medium"}</span>
                        <span className={`badge ${STATUS_STYLE[t.status] || STATUS_STYLE.open}`}>{STATUS_LABEL[t.status] || t.status}</span>
                      </div>
                    </div>
                    <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-muted">{t.body}</p>
                    <p className="mt-2.5 text-[11px] text-muted">Sent {new Date(t.createdAt).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}</p>
                  </motion.div>
                ))}
              </div>
            )}
          </div>

          <div className="card p-5 sm:p-6">
            <h3 className="flex items-center gap-2 font-display text-[15px] font-bold text-primary"><ShieldQuestion className="h-4 w-4 text-royal" /> Quick help</h3>
            <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
              <Link href="/student/attendance" className="group flex items-center gap-3 rounded-xl border border-border bg-bg/40 px-3.5 py-3 text-sm font-semibold text-primary transition hover:border-royal/40 hover:bg-light-blue/50">
                <Wrench className="h-4 w-4 shrink-0 text-royal" /> <span className="flex-1">Attendance correction</span> <ArrowRight className="h-3.5 w-3.5 text-muted transition-transform group-hover:translate-x-0.5" />
              </Link>
              <Link href="/faq" className="group flex items-center gap-3 rounded-xl border border-border bg-bg/40 px-3.5 py-3 text-sm font-semibold text-primary transition hover:border-royal/40 hover:bg-light-blue/50">
                <LifeBuoy className="h-4 w-4 shrink-0 text-royal" /> <span className="flex-1">Read the FAQ</span> <ArrowRight className="h-3.5 w-3.5 text-muted transition-transform group-hover:translate-x-0.5" />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
