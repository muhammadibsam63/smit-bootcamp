"use client";
import { useCallback, useEffect, useState } from "react";
import { BookOpen, Save, CheckCircle2, AlertCircle, ExternalLink, Info, Lock } from "@/components/icons";
import Link from "next/link";

type Bootcamp = {
  _id: string; name: string; slug: string; tagline?: string; description?: string; durationWeeks?: number;
  status: "draft" | "published" | "archived"; topics?: string[]; technologies?: string[]; eligibility?: string;
};

export default function BlockchainProgramPage() {
  const [bootcamp, setBootcamp] = useState<Bootcamp | null>(null);
  const [form, setForm] = useState({ tagline: "", description: "", durationWeeks: 12, status: "published", topics: "", technologies: "", eligibility: "" });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [dirty, setDirty] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/bootcamps", { credentials: "include" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Could not load the program");
      const b: Bootcamp | undefined = json.data?.item;
      if (!b) throw new Error("Program record was not returned. Saving is disabled until it loads.");
      if (b) {
        setBootcamp(b);
        setForm({
          tagline: b.tagline || "Learn · Build · Innovate",
          description: b.description || "",
          durationWeeks: b.durationWeeks || 12,
          status: b.status || "published",
          topics: (b.topics || []).join("\n"),
          technologies: (b.technologies || []).join(", "),
          eligibility: b.eligibility || "",
        });
      }
    } catch (e: any) { setMessage({ type: "err", text: `${e.message || "Could not load the program"} — form disabled so nothing gets overwritten.` }); }
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const update = (patch: Partial<typeof form>) => { setForm((f) => ({ ...f, ...patch })); setDirty(true); setMessage(null); };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bootcamp) { setMessage({ type: "err", text: "Program has not loaded yet — reload before saving." }); return; }
    setSaving(true); setMessage(null);
    try {
      const res = await fetch("/api/bootcamps", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          tagline: form.tagline.trim(),
          description: form.description.trim(),
          durationWeeks: Number(form.durationWeeks),
          status: form.status,
          topics: form.topics.split("\n").map((t) => t.trim()).filter(Boolean),
          technologies: form.technologies.split(",").map((t) => t.trim()).filter(Boolean),
          eligibility: form.eligibility.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not save program");
      setMessage({ type: "ok", text: "Blockchain 8.0 program details saved." });
      setDirty(false);
      await load();
    } catch (e: any) { setMessage({ type: "err", text: e.message || "Could not save program" }); }
    setSaving(false);
  };

  if (loading) return <div className="space-y-5"><div className="skeleton h-28" /><div className="skeleton h-96" /></div>;

  return (
    <div className="space-y-6">
      <div className="relative overflow-hidden rounded-[1.75rem] bg-gradient-to-br from-[#075B49] via-[#123a72] to-[#08745B] p-6 text-white sm:p-8">
        <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-[#F5C45E]/25 blur-3xl" aria-hidden="true" />
        <div className="relative">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-3 py-1 text-xs font-semibold"><Lock className="h-3.5 w-3.5" /> Single program</span>
          <h2 className="mt-3 font-display text-[2rem] font-extrabold tracking-[-0.03em] sm:text-[2.4rem]">{bootcamp?.name || "Blockchain 8.0"}</h2>
          <p className="mt-1 text-sm font-medium text-white/80">{form.tagline || "Learn · Build · Innovate"}</p>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-white/75">SMIT BOOTCAMP runs this program only. Batches, students, mentors, attendance, assignments, projects and certificates all belong to Blockchain 8.0.</p>
          <div className="mt-4 flex flex-wrap gap-2 text-xs">
            <span className="rounded-full bg-white/10 px-3 py-1 font-semibold">Slug: {bootcamp?.slug}</span>
            <span className={`rounded-full px-3 py-1 font-semibold ${form.status === "published" ? "bg-[#16A36A] text-white" : "bg-[#F5C45E] text-[#075B49]"}`}>{form.status === "published" ? "Published on website" : form.status === "draft" ? "Draft (hidden from website)" : "Archived"}</span>
            <Link href="/bootcamps/blockchain-8-0" target="_blank" className="inline-flex items-center gap-1 rounded-full bg-white/10 px-3 py-1 font-semibold hover:bg-white/20"><ExternalLink className="h-3 w-3" /> View public page</Link>
          </div>
        </div>
      </div>

      <form onSubmit={save} className="card p-5 sm:p-6">
        <div className="flex items-start gap-2.5">
          <span className="icon-tile h-10 w-10 rounded-xl"><BookOpen className="h-5 w-5" /></span>
          <div>
            <h3 className="font-display text-[16px] font-bold text-primary">Program information</h3>
            <p className="text-xs text-muted">These details appear on the public Blockchain 8.0 page.</p>
          </div>
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="program-tagline">Tagline</label>
            <input id="program-tagline" className="input" value={form.tagline} maxLength={120} onChange={(e) => update({ tagline: e.target.value })} />
          </div>
          <div>
            <label className="label" htmlFor="program-duration">Duration (weeks)</label>
            <input id="program-duration" type="number" min={1} max={104} className="input" value={form.durationWeeks} onChange={(e) => update({ durationWeeks: Number(e.target.value) })} />
          </div>
          <div className="sm:col-span-2">
            <label className="label" htmlFor="program-description">Description</label>
            <textarea id="program-description" className="input min-h-[110px]" maxLength={4000} value={form.description} onChange={(e) => update({ description: e.target.value })} />
          </div>
          <div>
            <label className="label" htmlFor="program-topics">Curriculum topics (one per line)</label>
            <textarea id="program-topics" className="input min-h-[150px]" value={form.topics} onChange={(e) => update({ topics: e.target.value })} />
          </div>
          <div>
            <label className="label" htmlFor="program-technologies">Technologies (comma separated)</label>
            <textarea id="program-technologies" className="input min-h-[90px]" value={form.technologies} onChange={(e) => update({ technologies: e.target.value })} />
            <label className="label mt-4" htmlFor="program-eligibility">Eligibility</label>
            <textarea id="program-eligibility" className="input min-h-[80px]" value={form.eligibility} onChange={(e) => update({ eligibility: e.target.value })} />
          </div>
          <div>
            <label className="label" htmlFor="program-status">Publishing status</label>
            <select id="program-status" className="input" value={form.status} onChange={(e) => update({ status: e.target.value })}>
              <option value="published">Published</option>
              <option value="draft">Draft</option>
              <option value="archived">Archived</option>
            </select>
            <p className="mt-2 flex items-start gap-1.5 text-xs text-muted"><Info className="mt-0.5 h-3.5 w-3.5 shrink-0" /> Draft hides the program details on the public website. The program record is never deleted.</p>
          </div>
        </div>

        {message && (
          <p role={message.type === "err" ? "alert" : "status"} className={`mt-4 flex items-start gap-2 rounded-xl px-3.5 py-2.5 text-sm ${message.type === "ok" ? "bg-[#16A36A]/10 text-[#08745B]" : "bg-[#DC4545]/10 text-[#B42323]"}`}>
            {message.type === "ok" ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> : <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />} {message.text}
          </p>
        )}

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button type="submit" className="btn btn-primary" disabled={saving || !dirty || !bootcamp}>{saving ? "Saving…" : <><Save className="h-4 w-4" /> Save program</>}</button>
          {dirty && <span className="text-xs font-medium text-[#96600F]">Unsaved changes</span>}
        </div>
      </form>
    </div>
  );
}
