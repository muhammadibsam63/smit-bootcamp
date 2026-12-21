"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { ClipboardList, Clock, CheckCircle2, AlertCircle, Timer } from "@/components/icons";
import { Card } from "@/components/ui/Card";
import { Spinner, EmptyState } from "@/components/ui/Spinner";
import { Badge } from "@/components/ui/Badge";
import { nowMs } from "@/lib/quiz-helpers";

export default function StudentQuizzes() {
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [active, setActive] = useState<any | null>(null);
  const [answers, setAnswers] = useState<Record<string, { index?: number; text?: string }>>({});
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [deadline, setDeadline] = useState<number | null>(null);
  const [now, setNow] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetch("/api/quizzes", { credentials: "include" });
    const json = await res.json();
    setItems(res.ok ? json.data?.items || [] : []);
    setLoading(false);
  }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { setNow(nowMs()); const t = window.setInterval(() => setNow(nowMs()), 1000); return () => window.clearInterval(t); }, []);

  const deadlineRef = useRef<number | null>(null);
  const start = (quiz: any) => {
    setActive(quiz); setAnswers({}); setMessage(null);
    deadlineRef.current = quiz.timeLimitMinutes ? nowMs() + quiz.timeLimitMinutes * 60000 : null;
    setDeadline(deadlineRef.current);
  };

  const submit = async () => {
    if (!active) return;
    setSubmitting(true); setMessage(null);
    try {
      const payload = { answers: active.questions.map((q: any) => ({ questionId: String(q._id), ...(q.type === "mcq" ? { index: answers[q._id]?.index } : { text: answers[q._id]?.text || "" }) })) };
      const res = await fetch(`/api/quizzes/${active._id}/attempt`, { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify(payload) });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not submit attempt");
      setMessage({ type: "ok", text: `${json.data.message}${json.data.result ? ` Score: ${json.data.result.score}/${json.data.result.maxScore}.` : ""}` });
      setActive(null); setDeadline(null); await load();
    } catch (e: any) { setMessage({ type: "err", text: e.message || "Could not submit attempt" }); }
    setSubmitting(false);
  };

  const remaining = deadline ? Math.max(0, Math.ceil((deadline - now) / 1000)) : null;
  const canTake = (q: any) => q.status === "published" && q.attemptsLeft > 0 && (!q.availableFrom || new Date(q.availableFrom).getTime() <= now) && (!q.availableUntil || new Date(q.availableUntil).getTime() >= now) && (!deadline || remaining! > 0);

  if (loading) return <Card><Spinner /></Card>;

  return (
    <div className="space-y-6">
      <div>
        <p className="eyebrow"><ClipboardList className="h-3.5 w-3.5" /> Blockchain 8.0 · Assessments</p>
        <h2 className="mt-1.5 font-display text-[1.7rem] font-extrabold tracking-[-0.03em] text-primary">Quizzes &amp; assessments</h2>
        <p className="mt-1 text-sm text-muted">Take assessments for your batch. Answers are scored on the server.</p>
      </div>
      {message && <p role={message.type === "err" ? "alert" : "status"} className={`flex items-start gap-2 rounded-xl px-4 py-3 text-sm ${message.type === "ok" ? "bg-[#16A36A]/10 text-[#08745B]" : "bg-[#DC4545]/10 text-[#B42323]"}`}>{message.type === "ok" ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> : <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />}{message.text}</p>}

      {active ? (
        <div className="card p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div><h3 className="font-display text-lg font-extrabold text-primary">{active.title}</h3>{active.description && <p className="text-sm text-muted">{active.description}</p>}</div>
            <div className="flex items-center gap-2">
              {remaining !== null && <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${remaining <= 60 ? "bg-[#DC4545]/12 text-[#B42323]" : "bg-light-blue text-royal-dark"}`}><Timer className="h-3.5 w-3.5" /> {Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, "0")}</span>}
              <button className="btn btn-ghost btn-sm" onClick={() => { setActive(null); setDeadline(null); }}>Cancel</button>
            </div>
          </div>
          <div className="mt-5 space-y-4">
            {active.questions.map((q: any, i: number) => (
              <fieldset key={q._id} className="rounded-2xl border border-border p-4">
                <legend className="px-1 text-xs font-bold text-royal-dark">Question {i + 1} · {q.marks} mark{q.marks === 1 ? "" : "s"}</legend>
                <p className="text-sm font-semibold text-primary">{q.prompt}</p>
                {q.type === "mcq" ? (
                  <div className="mt-2 space-y-1.5">
                    {(q.options || []).map((o: string, oi: number) => (
                      <label key={oi} className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-light-blue/50">
                        <input type="radio" name={`ans-${q._id}`} checked={answers[q._id]?.index === oi} onChange={() => setAnswers((a) => ({ ...a, [q._id]: { index: oi } }))} className="accent-[#08745B]" /> {o}
                      </label>
                    ))}
                  </div>
                ) : <input className="input mt-2" placeholder="Write your answer" value={answers[q._id]?.text || ""} onChange={(e) => setAnswers((a) => ({ ...a, [q._id]: { text: e.target.value } }))} />}
              </fieldset>
            ))}
          </div>
          {message?.type === "err" && <p role="alert" className="mt-3 text-sm text-[#B42323]">{message.text}</p>}
          <button className="btn btn-primary mt-5" onClick={submit} disabled={submitting || (remaining !== null && remaining <= 0)}>{submitting ? "Submitting…" : remaining === 0 ? "Time is over" : "Submit assessment"}</button>
        </div>
      ) : items.length === 0 ? (
        <Card><EmptyState title="No assessments yet" description="Your mentor or HR has not published an assessment for your batch." /></Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {items.map((q) => (
            <div key={q._id} className="card flex h-full flex-col p-5">
              <div className="flex items-start justify-between gap-2"><h3 className="font-display text-base font-bold text-primary">{q.title}</h3><Badge status={q.status}>{q.status === "closed" ? "Closed" : q.status === "published" ? "Open" : "Draft"}</Badge></div>
              {q.description && <p className="mt-1 text-sm text-muted">{q.description}</p>}
              <div className="mt-3 flex flex-wrap gap-2 text-xs text-muted">
                <span className="chip">{q.questions?.length || 0} questions</span>
                {q.timeLimitMinutes ? <span className="chip"><Clock className="h-3 w-3" /> {q.timeLimitMinutes} min</span> : null}
                <span className="chip">Attempts left: {q.attemptsLeft}</span>
              </div>
              {q.result && <p className="mt-3 rounded-xl bg-[#16A36A]/10 px-3 py-2 text-sm font-semibold text-[#08745B]">Result: {q.result.score}/{q.result.maxScore}</p>}
              {q.status === "draft" && <p className="mt-2 text-xs text-muted">Available once published.</p>}
              {q.status === "published" && q.attemptsLeft <= 0 && <p className="mt-2 text-xs text-muted">No attempts left.</p>}
              <div className="mt-auto pt-4">
                <button className="btn btn-primary w-full" disabled={!canTake(q)} onClick={() => start(q)}>{q.attemptsLeft <= 0 ? "No attempts left" : q.status !== "published" ? "Not open" : "Start assessment"}</button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
