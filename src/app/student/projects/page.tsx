"use client";
import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { FolderKanban, Plus, CheckCircle2, Circle, CalendarDays, Award, Loader2, X, Send, Sparkles } from "@/components/icons";

const ORDER = ["proposed", "in_progress", "review", "completed"];
const LABEL: Record<string, string> = { proposed: "Proposed", in_progress: "In progress", review: "In review", completed: "Completed" };
const CHIP: Record<string, string> = {
  proposed: "bg-light-blue text-royal-dark dark:text-royal",
  in_progress: "bg-[#F5C45E]/20 text-[#96600F] dark:text-[#F8D488]",
  review: "bg-[#0879D5]/15 text-[#065E9E] dark:text-[#BFE0F5]",
  completed: "bg-[#16A36A]/12 text-[#08745B] dark:text-[#B9E5D5]",
};

export default function StudentProjects() {
  const [items, setItems] = useState<any[]>([]);
  const [batchId, setBatchId] = useState("");
  const [hasBatch, setHasBatch] = useState(true);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ title: "", description: "" });
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const [pRes, hRes] = await Promise.all([
        fetch("/api/projects", { credentials: "include" }).then((r) => r.json()),
        fetch("/api/student/home", { credentials: "include" }).then((r) => r.json()),
      ]);
      setItems(pRes.data?.items || []);
      const b = hRes.data?.batch;
      setBatchId(b?._id || "");
      setHasBatch(!!b?._id);
    } catch { /* keep current */ }
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasBatch) return;
    setSaving(true); setMessage(null);
    try {
      const res = await fetch("/api/projects", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify({ title: form.title, description: form.description, batchId }) });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not create project");
      setMessage({ type: "ok", text: "Project created. Your mentor can now review it." });
      setForm({ title: "", description: "" });
      setOpen(false);
      await load();
    } catch (err: any) { setMessage({ type: "err", text: err.message || "Could not create project" }); }
    setSaving(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow"><FolderKanban className="h-3.5 w-3.5" /> Build</p>
          <h2 className="mt-1.5 font-display text-[1.7rem] font-extrabold tracking-[-0.03em] text-primary">Projects</h2>
          <p className="mt-1.5 text-sm text-muted">Track your project from idea to evaluation. Milestones and scores come from your mentor.</p>
        </div>
        <button onClick={() => { setMessage(null); setOpen((v) => !v); }} disabled={!hasBatch} className="btn btn-primary btn-sm" title={!hasBatch ? "You need an active batch to start a project" : undefined}>
          {open ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />} {open ? "Close" : "New project"}
        </button>
      </div>

      <AnimatePresence>
        {message && (
          <motion.div role={message.type === "err" ? "alert" : "status"} initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className={`flex items-center gap-2 rounded-xl px-4 py-3 text-sm ${message.type === "ok" ? "bg-[#16A36A]/10 text-[#08745B] dark:text-[#B9E5D5]" : "bg-[#DC4545]/10 text-[#B42323] dark:text-[#F3B4B4]"}`}>
            {message.type === "ok" ? <CheckCircle2 className="h-4 w-4 shrink-0" /> : <X className="h-4 w-4 shrink-0" />} {message.text}
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }} className="overflow-hidden">
            <form onSubmit={submit} className="card space-y-4 p-5 sm:p-6">
              <p className="flex items-center gap-2 font-display text-base font-bold text-primary"><Sparkles className="h-4 w-4 text-royal" /> Start a new project</p>
              <div>
                <label className="label" htmlFor="proj-title">Project title</label>
                <input id="proj-title" className="input" placeholder="e.g. Campus Event Finder" required minLength={2} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
              </div>
              <div>
                <label className="label" htmlFor="proj-desc">Describe your idea</label>
                <textarea id="proj-desc" className="input min-h-[90px]" placeholder="What will it do? Who is it for? Which tools will you use?" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
              </div>
              <div className="flex flex-wrap gap-3">
                <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} {saving ? "Creating…" : "Create project"}</button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setOpen(false)}>Cancel</button>
              </div>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      {loading ? (
        <div className="space-y-4">{[1, 2].map((i) => <div key={i} className="skeleton h-52" />)}</div>
      ) : items.length === 0 ? (
        <div className="card p-12 text-center">
          <span className="icon-tile mx-auto"><FolderKanban className="h-5 w-5" /></span>
          <p className="mt-4 font-display text-lg font-bold text-primary">No projects yet</p>
          <p className="mt-1.5 text-sm text-muted">{hasBatch ? "Create your first project and start building your portfolio." : "You need an active batch before you can start a project."}</p>
          {hasBatch && <button onClick={() => setOpen(true)} className="btn btn-primary mt-5"><Plus className="h-4 w-4" /> New project</button>}
        </div>
      ) : (
        <div className="space-y-5">
          {items.map((p) => {
            const idx = Math.max(0, ORDER.indexOf(p.status));
            const pct = Math.round((idx / (ORDER.length - 1)) * 100);
            const ms: any[] = p.milestones || [];
            return (
              <div key={p._id} className="card overflow-hidden">
                <div className="p-5 sm:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="font-display text-[18px] font-extrabold text-primary">{p.title}</h3>
                      {p.description && <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted">{p.description}</p>}
                    </div>
                    <div className="flex items-center gap-2">
                      {typeof p.score === "number" && <span className="inline-flex items-center gap-1.5 rounded-full bg-[#16A36A]/12 px-3 py-1.5 text-xs font-bold text-[#08745B] dark:text-[#B9E5D5]"><Award className="h-3.5 w-3.5" /> Score {p.score}</span>}
                      <span className={`badge ${CHIP[p.status] || "bg-light-blue text-royal"}`}>{LABEL[p.status] || p.status}</span>
                    </div>
                  </div>

                  {/* Status stepper */}
                  <div className="mt-6">
                    <div className="relative flex items-center justify-between">
                      <div className="absolute left-0 right-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-light-blue" aria-hidden="true" />
                      <motion.div className="absolute left-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-gradient-to-r from-[#075B49] to-[#08745B]" initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }} aria-hidden="true" />
                      {ORDER.map((st, i) => {
                        const done = i <= idx;
                        return (
                          <div key={st} className="relative z-10 flex flex-col items-center gap-1.5">
                            <span className={`flex h-7 w-7 items-center justify-center rounded-full border-2 transition ${done ? "border-royal bg-royal text-white" : "border-border bg-card text-muted"}`}>
                              {done ? <CheckCircle2 className="h-4 w-4" /> : <Circle className="h-3 w-3" />}
                            </span>
                            <span className={`text-[10.5px] font-semibold sm:text-[11.5px] ${done ? "text-primary" : "text-muted"}`}>{LABEL[st]}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div className="border-t border-border bg-bg/40 p-5 sm:p-6">
                  <p className="text-xs font-bold uppercase tracking-[0.14em] text-muted">Milestones</p>
                  {ms.length === 0 ? (
                    <p className="mt-2 text-sm text-muted">Milestones are added by your mentor. Check back after your next review.</p>
                  ) : (
                    <ol className="mt-3 space-y-2.5">
                      {ms.map((m, i) => (
                        <li key={i} className="flex items-start gap-3 rounded-xl border border-border bg-card px-3.5 py-3">
                          <span className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${m.done ? "bg-[#16A36A] text-white" : "border border-border bg-bg text-muted"}`}>{m.done ? <CheckCircle2 className="h-3.5 w-3.5" /> : <Circle className="h-3 w-3" />}</span>
                          <div className="min-w-0 flex-1">
                            <p className={`text-sm font-semibold ${m.done ? "text-primary" : "text-primary/85"}`}>{m.title}</p>
                            {m.dueDate && <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted"><CalendarDays className="h-3 w-3" /> {new Date(m.dueDate).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</p>}
                          </div>
                          <span className={`badge ${m.done ? "bg-[#16A36A]/12 text-[#08745B] dark:text-[#B9E5D5]" : "bg-light-blue text-royal-dark dark:text-royal"}`}>{m.done ? "Done" : "Open"}</span>
                        </li>
                      ))}
                    </ol>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
