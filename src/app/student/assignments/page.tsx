"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ClipboardList, CalendarDays, Upload, Send, Paperclip, CheckCircle2, AlertCircle, Loader2, Link2, MessageSquare, Award, ChevronDown, X } from "@/components/icons";

type Filter = "all" | "pending" | "submitted" | "graded";

function dueMeta(due?: string | null) {
  if (!due) return { text: "No deadline", urgent: false, overdue: false };
  const d = new Date(due);
  const days = Math.ceil((d.getTime() - Date.now()) / 86400000);
  if (days < 0) return { text: `Overdue by ${Math.abs(days)} day${Math.abs(days) === 1 ? "" : "s"}`, urgent: true, overdue: true };
  if (days === 0) return { text: "Due today", urgent: true, overdue: false };
  if (days === 1) return { text: "Due tomorrow", urgent: true, overdue: false };
  return { text: `Due in ${days} days`, urgent: false, overdue: false };
}

export default function StudentAssignments() {
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<Filter>("all");
  const [openId, setOpenId] = useState<string | null>(null);
  const [forms, setForms] = useState<Record<string, { content: string; fileUrl: string; fileName: string }>>({});
  const [uploading, setUploading] = useState<Record<string, number>>({});
  const [submittingId, setSubmittingId] = useState("");
  const [messages, setMessages] = useState<Record<string, { type: "ok" | "err"; text: string }>>({});
  const fileRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const load = useCallback(async () => {
    try {
      const [aRes, sRes] = await Promise.all([
        fetch("/api/assignments", { credentials: "include" }).then((r) => r.json()),
        fetch("/api/submissions", { credentials: "include" }).then((r) => r.json()),
      ]);
      const subs: any[] = sRes.data?.items || [];
      const map = new Map(subs.map((s) => [String(s.assignmentId), s]));
      const list = (aRes.data?.items || []).map((a: any) => ({ ...a, submission: map.get(String(a._id)) || null }));
      setItems(list);
    } catch { /* keep current list */ }
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const stats = useMemo(() => ({
    all: items.length,
    pending: items.filter((a) => !a.submission).length,
    submitted: items.filter((a) => a.submission && a.submission.status === "submitted").length,
    graded: items.filter((a) => a.submission?.status === "graded").length,
  }), [items]);

  const filtered = useMemo(() => {
    if (filter === "pending") return items.filter((a) => !a.submission);
    if (filter === "submitted") return items.filter((a) => a.submission && a.submission.status === "submitted");
    if (filter === "graded") return items.filter((a) => a.submission?.status === "graded");
    return items;
  }, [items, filter]);

  const formFor = (id: string) => forms[id] || { content: "", fileUrl: "", fileName: "" };

  const updateForm = (id: string, patch: Partial<{ content: string; fileUrl: string; fileName: string }>) => {
    setForms((f) => ({ ...f, [id]: { ...formFor(id), ...patch } }));
  };

  const uploadFile = (id: string, file: File) => {
    setMessages((m) => { const c = { ...m }; delete c[id]; return c; });
    if (file.size > 5 * 1024 * 1024) { setMessages((m) => ({ ...m, [id]: { type: "err", text: "File is too large. Maximum size is 5 MB." } })); return; }
    setUploading((u) => ({ ...u, [id]: 1 }));
    const fd = new FormData();
    fd.append("file", file);
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/uploads");
    xhr.withCredentials = true;
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) setUploading((u) => ({ ...u, [id]: Math.round((e.loaded / e.total) * 100) })); };
    xhr.onload = () => {
      setUploading((u) => { const c = { ...u }; delete c[id]; return c; });
      try {
        const json = JSON.parse(xhr.responseText);
        if (xhr.status >= 200 && xhr.status < 300 && json.success) {
          updateForm(id, { fileUrl: json.data.url, fileName: json.data.name || file.name });
          setMessages((m) => ({ ...m, [id]: { type: "ok", text: `File uploaded: ${json.data.name || file.name}` } }));
        } else {
          setMessages((m) => ({ ...m, [id]: { type: "err", text: json.error || "Upload failed" } }));
        }
      } catch { setMessages((m) => ({ ...m, [id]: { type: "err", text: "Upload failed. Please try again." } })); }
    };
    xhr.onerror = () => {
      setUploading((u) => { const c = { ...u }; delete c[id]; return c; });
      setMessages((m) => ({ ...m, [id]: { type: "err", text: "Network error while uploading." } }));
    };
    xhr.send(fd);
  };

  const submit = async (e: React.FormEvent, a: any) => {
    e.preventDefault();
    const f = formFor(a._id);
    if (!f.content.trim() && !f.fileUrl.trim()) {
      setMessages((m) => ({ ...m, [a._id]: { type: "err", text: "Add your answer or attach a file before submitting." } }));
      return;
    }
    setSubmittingId(a._id);
    setMessages((m) => { const c = { ...m }; delete c[a._id]; return c; });
    try {
      const res = await fetch("/api/submissions", {
        method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include",
        body: JSON.stringify({ assignmentId: a._id, content: f.content.trim(), fileUrl: f.fileUrl.trim() || undefined }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not submit assignment");
      setMessages((m) => ({ ...m, [a._id]: { type: "ok", text: a.submission ? "Submission updated." : "Assignment submitted successfully." } }));
      setOpenId(null);
      setForms((prev) => { const c = { ...prev }; delete c[a._id]; return c; });
      await load();
    } catch (err: any) {
      setMessages((m) => ({ ...m, [a._id]: { type: "err", text: err.message || "Could not submit assignment" } }));
    }
    setSubmittingId("");
  };

  const tabs: { key: Filter; label: string }[] = [
    { key: "all", label: `All (${stats.all})` },
    { key: "pending", label: `Pending (${stats.pending})` },
    { key: "submitted", label: `Submitted (${stats.submitted})` },
    { key: "graded", label: `Graded (${stats.graded})` },
  ];

  return (
    <div className="space-y-6">
      <div>
        <p className="eyebrow"><ClipboardList className="h-3.5 w-3.5" /> Academics</p>
        <h2 className="mt-1.5 font-display text-[1.7rem] font-extrabold tracking-[-0.03em] text-primary">Assignments</h2>
        <p className="mt-1.5 text-sm text-muted">See deadlines, submit your work, attach files and read mentor feedback.</p>
      </div>

      <div className="flex flex-wrap gap-2">
        {tabs.map((t) => (
          <button key={t.key} onClick={() => setFilter(t.key)} className={`rounded-xl px-3.5 py-2 text-[13px] font-semibold transition ${filter === t.key ? "bg-royal text-white shadow-md shadow-royal/25" : "border border-border bg-card text-muted hover:bg-light-blue hover:text-primary"}`} aria-pressed={filter === t.key}>{t.label}</button>
        ))}
      </div>

      {loading ? (
        <div className="space-y-4">{[1, 2, 3].map((i) => <div key={i} className="skeleton h-36" />)}</div>
      ) : filtered.length === 0 ? (
        <div className="card p-12 text-center">
          <span className="icon-tile mx-auto"><ClipboardList className="h-5 w-5" /></span>
          <p className="mt-4 font-display text-lg font-bold text-primary">{items.length === 0 ? "No assignments published yet" : "Nothing in this filter"}</p>
          <p className="mt-1.5 text-sm text-muted">{items.length === 0 ? "Your mentor will publish assignments for your batch here." : "Try another tab to see your assignments."}</p>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((a) => {
            const meta = dueMeta(a.dueDate);
            const sub = a.submission;
            const locked = sub?.status === "graded";
            const isOpen = openId === a._id;
            const f = formFor(a._id);
            const up = uploading[a._id];
            const msg = messages[a._id];
            return (
              <div key={a._id} className={`card overflow-hidden transition ${isOpen ? "border-royal/35 shadow-[0_18px_44px_-26px_rgba(6,78,59,0.5)]" : ""}`}>
                <div className="p-5 sm:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-display text-[17px] font-extrabold text-primary">{a.title}</h3>
                        {sub?.status === "graded" ? (
                          <span className="badge bg-[#16A36A]/12 text-[#08745B] dark:text-[#B9E5D5]"><CheckCircle2 className="h-3 w-3" /> Graded{sub.score != null ? ` · ${sub.score}/${sub.maxScore || a.maxScore || 100}` : ""}</span>
                        ) : sub ? (
                          <span className="badge bg-light-blue text-royal-dark dark:text-royal"><CheckCircle2 className="h-3 w-3" /> Submitted</span>
                        ) : (
                          <span className={`badge ${meta.overdue ? "bg-[#DC4545]/12 text-[#B42323] dark:text-[#F3B4B4]" : meta.urgent ? "bg-[#F5C45E]/20 text-[#96600F] dark:text-[#F8D488]" : "bg-light-blue text-royal-dark dark:text-royal"}`}>{meta.text}</span>
                        )}
                      </div>
                      {a.description && <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted">{a.description}</p>}
                      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted">
                        <span className="inline-flex items-center gap-1.5"><CalendarDays className="h-3.5 w-3.5" /> Due: <strong className="font-semibold text-primary">{a.dueDate ? new Date(a.dueDate).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" }) : "No deadline"}</strong></span>
                        <span className="inline-flex items-center gap-1.5"><Award className="h-3.5 w-3.5" /> Max score: <strong className="font-semibold text-primary">{a.maxScore || 100}</strong></span>
                        {sub?.submittedAt && <span className="inline-flex items-center gap-1.5"><Send className="h-3.5 w-3.5" /> Sent: <strong className="font-semibold text-primary">{new Date(sub.submittedAt).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</strong>{sub.late ? " (late)" : ""}</span>}
                      </div>
                    </div>
                    {!locked && (
                      <button onClick={() => { setOpenId(isOpen ? null : a._id); setMessages((m) => { const c = { ...m }; delete c[a._id]; return c; }); }} className={`btn btn-sm ${sub ? "btn-secondary" : "btn-primary"} shrink-0`} aria-expanded={isOpen}>
                        {sub ? "Update submission" : "Submit work"} <ChevronDown className={`h-4 w-4 transition-transform ${isOpen ? "rotate-180" : ""}`} />
                      </button>
                    )}
                  </div>

                  {(sub?.content || sub?.fileUrl || sub?.feedback) && (
                    <div className="mt-4 grid gap-3 sm:grid-cols-2">
                      {(sub?.content || sub?.fileUrl) && (
                        <div className="rounded-2xl border border-border bg-bg/50 p-4">
                          <p className="text-xs font-bold uppercase tracking-[0.12em] text-muted">Your submission</p>
                          {sub.content && <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-primary">{sub.content}</p>}
                          {sub.fileUrl && (
                            <a href={sub.fileUrl} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-royal-dark hover:underline dark:text-royal"><Paperclip className="h-3.5 w-3.5" /> View attached file</a>
                          )}
                        </div>
                      )}
                      {sub?.feedback && (
                        <div className="rounded-2xl border border-[#16A36A]/25 bg-[#16A36A]/6 p-4">
                          <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.12em] text-[#08745B] dark:text-[#B9E5D5]"><MessageSquare className="h-3.5 w-3.5" /> Mentor feedback</p>
                          <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-primary">{sub.feedback}</p>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <AnimatePresence initial={false}>
                  {isOpen && !locked && (
                    <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }} className="overflow-hidden border-t border-border bg-bg/40">
                      <form onSubmit={(e) => submit(e, a)} className="space-y-4 p-5 sm:p-6">
                        <div>
                          <label className="label" htmlFor={`content-${a._id}`}>Your answer</label>
                          <textarea id={`content-${a._id}`} className="input min-h-[110px]" placeholder="Write your answer, notes or a link to your work…" value={f.content} onChange={(e) => updateForm(a._id, { content: e.target.value })} />
                        </div>
                        <div className="grid gap-4 sm:grid-cols-2">
                          <div>
                            <label className="label">Attach a file <span className="font-normal text-muted">(PNG, JPG, PDF, ZIP, TXT · max 5 MB)</span></label>
                            <input ref={(el) => { fileRefs.current[a._id] = el; }} type="file" className="sr-only" accept=".png,.jpg,.jpeg,.webp,.gif,.pdf,.zip,.txt,.md" onChange={(e) => { const file = e.target.files?.[0]; if (file) uploadFile(a._id, file); e.target.value = ""; }} />
                            <div className="flex flex-wrap items-center gap-2">
                              <button type="button" onClick={() => fileRefs.current[a._id]?.click()} disabled={up != null} className="btn btn-secondary btn-sm">
                                {up != null ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />} {up != null ? `Uploading ${up}%` : "Choose file"}
                              </button>
                              {f.fileName && (
                                <span className="inline-flex max-w-full items-center gap-1.5 rounded-lg bg-light-blue px-2.5 py-1.5 text-xs font-semibold text-royal-dark dark:text-royal">
                                  <Paperclip className="h-3 w-3 shrink-0" /> <span className="truncate">{f.fileName}</span>
                                  <button type="button" aria-label="Remove file" onClick={() => updateForm(a._id, { fileUrl: "", fileName: "" })}><X className="h-3 w-3" /></button>
                                </span>
                              )}
                            </div>
                            {up != null && (
                              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-light-blue"><div className="h-full rounded-full bg-royal transition-all" style={{ width: `${up}%` }} /></div>
                            )}
                          </div>
                          <div>
                            <label className="label" htmlFor={`url-${a._id}`}>Or paste a link</label>
                            <div className="relative">
                              <Link2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                              <input id={`url-${a._id}`} className="input pl-9" placeholder="https://github.com/…" value={f.fileUrl.startsWith("/uploads/") ? "" : f.fileUrl} onChange={(e) => updateForm(a._id, { fileUrl: e.target.value, fileName: "" })} />
                            </div>
                          </div>
                        </div>

                        <AnimatePresence>
                          {msg && (
                            <motion.div role={msg.type === "err" ? "alert" : "status"} initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className={`flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-sm ${msg.type === "ok" ? "bg-[#16A36A]/10 text-[#08745B] dark:text-[#B9E5D5]" : "bg-[#DC4545]/10 text-[#B42323] dark:text-[#F3B4B4]"}`}>
                              {msg.type === "ok" ? <CheckCircle2 className="h-4 w-4 shrink-0" /> : <AlertCircle className="h-4 w-4 shrink-0" />} {msg.text}
                            </motion.div>
                          )}
                        </AnimatePresence>

                        <div className="flex flex-wrap items-center gap-3">
                          <button type="submit" className="btn btn-primary" disabled={submittingId === a._id || up != null}>
                            {submittingId === a._id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} {submittingId === a._id ? "Submitting…" : sub ? "Update submission" : "Submit assignment"}
                          </button>
                          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setOpenId(null)}>Cancel</button>
                          {sub && <span className="text-xs text-muted">You can update your work until it is graded.</span>}
                        </div>
                      </form>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
