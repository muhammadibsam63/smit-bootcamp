"use client";
import { useCallback, useEffect, useState } from "react";
import { ClipboardList, Plus, Trash2, AlertCircle, CheckCircle2, ChevronDown } from "@/components/icons";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Spinner, EmptyState } from "@/components/ui/Spinner";
import { Modal } from "@/components/ui/Modal";

type Question = { type: "mcq" | "short"; prompt: string; options: string[]; correctIndex: number; correctText: string; marks: number };
const emptyQuestion = (): Question => ({ type: "mcq", prompt: "", options: ["", "", "", ""], correctIndex: 0, correctText: "", marks: 1 });
const EMPTY = { batchId: "", title: "", description: "", timeLimitMinutes: 0, maxAttempts: 1, availableFrom: "", availableUntil: "", status: "draft", questions: [emptyQuestion()] as Question[] };

export default function HrQuizzesPage() {
  const [items, setItems] = useState<any[]>([]);
  const [batches, setBatches] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState(EMPTY);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [attempts, setAttempts] = useState<any[]>([]);
  const [pendingDelete, setPendingDelete] = useState<any | null>(null);

  const [loadError, setLoadError] = useState("");
  const load = useCallback(async () => {
    setLoading(true); setLoadError("");
    try {
      const [qr, br] = await Promise.all([fetch("/api/quizzes", { credentials: "include" }), fetch("/api/batches", { credentials: "include" })]);
      const q = await qr.json().catch(() => ({})); const b = await br.json().catch(() => ({}));
      if (!qr.ok) throw new Error(q.error || "Could not load assessments");
      setItems(q.data?.items || []); setBatches(br.ok ? b.data?.items || [] : []);
    } catch (e: any) { setLoadError(e.message || "Could not load assessments"); }
    setLoading(false);
  }, []);
  useEffect(() => { load(); }, [load]);

  const patchQ = (i: number, p: Partial<Question>) => setForm((f) => ({ ...f, questions: f.questions.map((q, idx) => (idx === i ? { ...q, ...p } : q)) }));
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setSaving(true); setError("");
    try {
      const res = await fetch("/api/quizzes", {
        method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include",
        body: JSON.stringify({
          batchId: form.batchId, title: form.title.trim(), description: form.description.trim() || undefined,
          status: form.status, maxAttempts: Number(form.maxAttempts) || 1,
          timeLimitMinutes: Number(form.timeLimitMinutes) > 0 ? Number(form.timeLimitMinutes) : undefined,
          availableFrom: form.availableFrom || undefined, availableUntil: form.availableUntil || undefined,
          questions: form.questions.map((q) => {
            if (q.type !== "mcq") { if (!q.correctText.trim()) throw new Error("Every short-answer question needs a correct answer."); return { type: q.type, prompt: q.prompt.trim(), correctText: q.correctText.trim(), marks: Number(q.marks) || 1 }; }
            const kept = q.options.map((o, idx) => ({ text: o.trim(), idx })).filter((o) => o.text);
            if (kept.length < 2) throw new Error("Every MCQ needs at least two filled options.");
            const correct = kept.findIndex((o) => o.idx === q.correctIndex);
            if (correct < 0) throw new Error("The option marked correct is blank — fill it or mark another option correct.");
            return { type: q.type, prompt: q.prompt.trim(), options: kept.map((o) => o.text), correctIndex: correct, marks: Number(q.marks) || 1 };
          }),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not create quiz");
      setOpen(false); setForm(EMPTY); setMsg("Assessment created."); await load();
    } catch (e: any) { setError(e.message || "Could not create quiz"); }
    setSaving(false);
  };

  const changeStatus = async (id: string, patch: any) => {
    setMsg("");
    const res = await fetch(`/api/quizzes/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify(patch) });
    const json = await res.json();
    if (!res.ok) { setError(json.error || "Update failed"); return; }
    await load();
    setError("");
  };
  const remove = async () => {
    if (!pendingDelete) return;
    const res = await fetch(`/api/quizzes/${pendingDelete._id}`, { method: "DELETE", credentials: "include" });
    const json = await res.json();
    if (!res.ok) { setError(json.error || "Delete failed"); setPendingDelete(null); return; }
    setPendingDelete(null); setMsg("Quiz deleted."); await load();
  };
  const viewAttempts = async (id: string) => {
    if (expanded === id) { setExpanded(null); return; }
    setExpanded(id); setAttempts([]);
    try {
      const res = await fetch(`/api/quizzes/${id}/attempt`, { credentials: "include" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Could not load attempts");
      setAttempts(json.data?.items || []);
    } catch (e: any) { setError(e.message); }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow"><ClipboardList className="h-3.5 w-3.5" /> Blockchain 8.0 · Academics</p>
          <h2 className="mt-1.5 font-display text-[1.7rem] font-extrabold tracking-[-0.03em] text-primary">Quizzes &amp; assessments</h2>
          <p className="mt-1 text-sm text-muted">Create assessments, publish them to a batch, and release results when ready.</p>
        </div>
        <button className="btn btn-primary" onClick={() => { setForm(EMPTY); setError(""); setOpen(true); }}><Plus className="h-4 w-4" /> New assessment</button>
      </div>
      {msg && <p role="status" className="flex items-center gap-2 rounded-xl bg-[#16A36A]/10 px-4 py-2.5 text-sm text-[#08745B]"><CheckCircle2 className="h-4 w-4" /> {msg}</p>}
      {loadError && <div role="alert" className="flex items-center justify-between gap-3 rounded-xl bg-[#DC4545]/10 px-4 py-2.5 text-sm text-[#B42323]"><span>{loadError}</span><button className="btn-secondary px-3 py-1 text-xs" onClick={load}>Retry</button></div>}
      {error && !open && <p role="alert" className="flex items-center gap-2 rounded-xl bg-[#DC4545]/10 px-4 py-2.5 text-sm text-[#B42323]"><AlertCircle className="h-4 w-4" /> {error}</p>}

      <Card>
        {loading ? <Spinner /> : items.length === 0 ? <EmptyState title="No assessments yet" description="Create a quiz for a Blockchain 8.0 batch." /> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted"><th className="py-3 pr-3">Assessment</th><th className="px-2">Batch</th><th className="px-2">Questions</th><th className="px-2">Attempts</th><th className="px-2">Status</th><th className="text-right">Actions</th></tr></thead>
              <tbody>
                {items.map((q) => {
                  const batch = batches.find((b) => b._id === (q.batchId?._id || q.batchId));
                  return (
                    <tr key={q._id} className="border-b border-border/50 align-top">
                      <td className="py-3 pr-3">
                        <p className="font-semibold text-primary">{q.title}</p>
                        {q.description && <p className="max-w-xs text-xs text-muted">{q.description}</p>}
                        {expanded === q._id && (
                          <div className="mt-2 rounded-xl bg-bg/50 p-3 text-xs">
                            {attempts.length === 0 ? <p className="text-muted">No attempts yet.</p> : attempts.map((a) => (
                              <p key={a._id} className="flex justify-between gap-3 py-1"><span>{a.studentId?.name || "Student"} · attempt {a.attemptNo}</span><span className="font-semibold tabular-nums">{a.score}/{a.maxScore}</span></p>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="px-2 text-xs text-muted">{batch?.name || "—"}</td>
                      <td className="px-2 tabular-nums">{q.questions?.length || 0}</td>
                      <td className="px-2 text-xs"><button className="text-royal underline" onClick={() => viewAttempts(q._id)}>{expanded === q._id ? "Hide" : "View"} <ChevronDown className={`inline h-3 w-3 ${expanded === q._id ? "rotate-180" : ""}`} /></button></td>
                      <td className="px-2"><Badge status={q.status}>{q.status}</Badge>{q.resultsPublished && <span className="mt-1 block text-[10px] font-semibold text-[#16A36A]">Results released</span>}</td>
                      <td className="whitespace-nowrap py-3 text-right">
                        {q.status === "draft" && <button className="btn btn-ghost btn-sm" onClick={() => changeStatus(q._id, { status: "published" })}>Publish</button>}
                        {q.status === "published" && <button className="btn btn-ghost btn-sm" onClick={() => changeStatus(q._id, { status: "closed", resultsPublished: true })}>Close &amp; release</button>}
                        {!q.resultsPublished && q.status !== "draft" && <button className="btn btn-ghost btn-sm" onClick={() => changeStatus(q._id, { resultsPublished: true })}>Release results</button>}
                        <button className="btn btn-ghost btn-sm text-[#B42323]" onClick={() => setPendingDelete(q)} aria-label={`Delete ${q.title}`}><Trash2 className="h-3.5 w-3.5" /></button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {pendingDelete && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-[#075B49]/50 p-4" role="dialog" aria-modal="true">
          <div className="card w-full max-w-md p-6">
            <h3 className="font-display text-lg font-extrabold text-primary">Delete this assessment?</h3>
            <p className="mt-2 text-sm text-muted"><strong className="text-primary">{pendingDelete.title}</strong> will be removed. Quizzes with student attempts cannot be deleted.</p>
            <div className="mt-5 flex justify-end gap-2"><button className="btn btn-secondary" onClick={() => setPendingDelete(null)}>Cancel</button><button className="btn bg-[#DC4545] text-white" onClick={remove}>Delete</button></div>
          </div>
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="New assessment">
        <form onSubmit={submit} className="space-y-3">
          <div><label className="label" htmlFor="q-batch">Batch</label><select id="q-batch" className="input" required value={form.batchId} onChange={(e) => setForm({ ...form, batchId: e.target.value })}><option value="">Select a batch</option>{batches.map((b) => <option key={b._id} value={b._id}>{b.name} ({b.code})</option>)}</select></div>
          <div><label className="label" htmlFor="q-title">Title</label><input id="q-title" className="input" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></div>
          <div><label className="label" htmlFor="q-desc">Description</label><textarea id="q-desc" className="input min-h-[60px]" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="label" htmlFor="q-min">Time limit (minutes, optional)</label><input id="q-min" type="number" min={0} max={600} className="input" value={form.timeLimitMinutes} onChange={(e) => setForm({ ...form, timeLimitMinutes: Number(e.target.value) })} /></div>
            <div><label className="label" htmlFor="q-att">Max attempts</label><input id="q-att" type="number" min={1} max={20} className="input" value={form.maxAttempts} onChange={(e) => setForm({ ...form, maxAttempts: Number(e.target.value) })} /></div>
            <div><label className="label" htmlFor="q-from">Available from</label><input id="q-from" type="datetime-local" className="input" value={form.availableFrom} onChange={(e) => setForm({ ...form, availableFrom: e.target.value })} /></div>
            <div><label className="label" htmlFor="q-until">Available until</label><input id="q-until" type="datetime-local" className="input" value={form.availableUntil} onChange={(e) => setForm({ ...form, availableUntil: e.target.value })} /></div>
          </div>
          <div className="max-h-64 space-y-3 overflow-y-auto pr-1">
            {form.questions.map((q, i) => (
              <div key={i} className="rounded-xl border border-border p-3">
                <div className="flex items-center justify-between"><p className="text-xs font-bold text-primary">Question {i + 1}</p>{form.questions.length > 1 && <button type="button" className="text-xs text-[#B42323]" onClick={() => setForm((f) => ({ ...f, questions: f.questions.filter((_, idx) => idx !== i) }))}>Remove</button>}</div>
                <div className="mt-2 grid grid-cols-3 gap-2">
                  <select className="input col-span-1 text-xs" value={q.type} onChange={(e) => patchQ(i, { type: e.target.value as any })}><option value="mcq">Multiple choice</option><option value="short">Short answer</option></select>
                  <input className="input col-span-2 text-xs" placeholder="Enter marks" type="number" min={0} max={100} value={q.marks} onChange={(e) => patchQ(i, { marks: Number(e.target.value) })} />
                </div>
                <input className="input mt-2 text-sm" required placeholder="Enter the question" value={q.prompt} onChange={(e) => patchQ(i, { prompt: e.target.value })} />
                {q.type === "mcq" ? (
                  <div className="mt-2 space-y-1.5">
                    {q.options.map((o, oi) => (
                      <div key={oi} className="flex items-center gap-2">
                        <input type="radio" name={`correct-${i}`} checked={q.correctIndex === oi} onChange={() => patchQ(i, { correctIndex: oi })} aria-label={`Option ${oi + 1} correct`} />
                        <input className="input py-1.5 text-xs" placeholder={`Option ${oi + 1}`} value={o} onChange={(e) => patchQ(i, { options: q.options.map((x, xi) => (xi === oi ? e.target.value : x)) })} />
                      </div>
                    ))}
                  </div>
                ) : <input className="input mt-2 text-xs" placeholder="Enter the accepted answer" value={q.correctText} onChange={(e) => patchQ(i, { correctText: e.target.value })} />}
              </div>
            ))}
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setForm((f) => ({ ...f, questions: [...f.questions, emptyQuestion()] }))}><Plus className="h-3.5 w-3.5" /> Add question</button>
          </div>
          <div><label className="label" htmlFor="q-status">Status</label><select id="q-status" className="input" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}><option value="draft">Draft</option><option value="published">Published</option></select></div>
          {error && <p role="alert" className="rounded-xl bg-[#DC4545]/10 px-3 py-2 text-sm text-[#B42323]">{error}</p>}
          <div className="flex justify-end gap-2 pt-2"><button type="button" className="btn btn-secondary" onClick={() => setOpen(false)} disabled={saving}>Cancel</button><button type="submit" className="btn btn-primary" disabled={saving}>{saving ? "Saving…" : "Create assessment"}</button></div>
        </form>
      </Modal>
    </div>
  );
}
