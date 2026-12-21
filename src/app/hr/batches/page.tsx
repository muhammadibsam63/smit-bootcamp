"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Layers, Plus, Search, Users, Pencil, Archive, CalendarDays, Clock, UserRound, Ban, CheckCircle2, AlertCircle, ArrowRightLeft } from "@/components/icons";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input, Select, Textarea } from "@/components/ui/Input";
import { Badge } from "@/components/ui/Badge";
import { Spinner, EmptyState } from "@/components/ui/Spinner";
import { Modal } from "@/components/ui/Modal";
import { Drawer } from "@/components/ui/Drawer";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";

type Mentor = { _id: string; name: string; email: string };
type Batch = {
  _id: string; name: string; code: string; description?: string; schedule?: string; shift?: string;
  startDate?: string; endDate?: string; mentorIds: Mentor[]; status: string; capacity?: number; enrolledCount?: number;
  bootcampId?: string | { _id: string; name?: string }; campusId?: string | { _id: string; name?: string };
};
type StudentRow = { _id: string; name: string; email: string; status?: string; emailVerified?: boolean; currentBatchId?: string | null; profile?: { phone?: string } };

const EMPTY_FORM = { name: "", code: "", description: "", schedule: "", shift: "05:00 PM – 11:00 PM", startDate: "", endDate: "", capacity: 30, status: "planned", mentorIds: [] as string[], bootcampId: "", campusId: "" };

export default function BatchesPage() {
  const [items, setItems] = useState<Batch[]>([]);
  const [mentors, setMentors] = useState<Mentor[]>([]);
  const [bootcamps, setBootcamps] = useState<any[]>([]);
  const [campuses, setCampuses] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [query, setQuery] = useState("");

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Batch | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  const [archiveTarget, setArchiveTarget] = useState<Batch | null>(null);

  const [drawerBatch, setDrawerBatch] = useState<Batch | null>(null);
  const [drawerTab, setDrawerTab] = useState<"enrolled" | "add">("enrolled");
  const [roster, setRoster] = useState<{ enrolled: StudentRow[]; available: StudentRow[]; capacity: number | null }>({ enrolled: [], available: [], capacity: null });
  const [rosterLoading, setRosterLoading] = useState(false);
  const [rosterError, setRosterError] = useState("");
  const [rosterQuery, setRosterQuery] = useState("");
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [rosterBusy, setRosterBusy] = useState(false);
  const [rosterMessage, setRosterMessage] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const res = await fetch("/api/batches", { credentials: "include" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not load batches");
      setItems(json.data?.items || []);
    } catch (e: any) { setError(e.message); }
    setLoading(false);
  }, []);

  const loadMentors = useCallback(async () => {
    try {
      const res = await fetch("/api/users?role=mentor&status=active&limit=100", { credentials: "include" });
      const json = await res.json();
      if (res.ok) setMentors(json.data?.items || []);
    } catch { /* ignore */ }
  }, []);

  useEffect(() => { load(); loadMentors(); }, [load, loadMentors]);
  useEffect(() => {
    Promise.all([
      fetch("/api/bootcamps", { credentials: "include" }).then((r) => r.json()).catch(() => null),
      fetch("/api/campuses", { credentials: "include" }).then((r) => r.json()).catch(() => null),
    ]).then(([b, c]) => { setBootcamps(b?.data?.items || []); setCampuses(c?.data?.items || []); });
  }, []);

  const filtered = useMemo(() => {
    return items.filter((b) => {
      if (statusFilter && b.status !== statusFilter) return false;
      if (query.trim()) {
        const q = query.trim().toLowerCase();
        if (!`${b.name} ${b.code} ${(b.mentorIds || []).map((m) => m.name).join(" ")}`.toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [items, statusFilter, query]);

  const openCreate = () => { setEditing(null); setForm(EMPTY_FORM); setFormError(""); setOpen(true); };
  const openEdit = (b: Batch) => {
    setEditing(b);
    setForm({
      name: b.name, code: b.code, description: b.description || "", schedule: b.schedule || "", shift: b.shift || "",
      startDate: b.startDate ? b.startDate.slice(0, 10) : "", endDate: b.endDate ? b.endDate.slice(0, 10) : "",
      capacity: b.capacity || 30, status: b.status === "archived" ? "archived" : b.status,
      mentorIds: (b.mentorIds || []).map((m) => m._id),
      bootcampId: (typeof b.bootcampId === "object" ? b.bootcampId?._id : b.bootcampId) || "",
      campusId: (typeof b.campusId === "object" ? b.campusId?._id : b.campusId) || "",
    });
    setFormError(""); setOpen(true);
  };

  const toggleMentor = (id: string) => setForm((f) => ({ ...f, mentorIds: f.mentorIds.includes(id) ? f.mentorIds.filter((x) => x !== id) : [...f.mentorIds, id] }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.bootcampId) { setFormError("Select a bootcamp for this batch."); return; }
    if (!form.campusId) { setFormError("Select a campus for this batch."); return; }
    setSaving(true); setFormError("");
    const payload = {
      name: form.name.trim(), code: form.code.trim().toUpperCase(), description: form.description.trim(),
      schedule: form.schedule.trim(), shift: form.shift.trim(),
      startDate: form.startDate || undefined, endDate: form.endDate || undefined,
      capacity: Number(form.capacity) || undefined, status: form.status === "archived" && !editing ? "planned" : form.status,
      mentorIds: form.mentorIds, bootcampId: form.bootcampId, campusId: form.campusId,
    };
    try {
      const res = await fetch(editing ? `/api/batches/${editing._id}` : "/api/batches", {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" }, credentials: "include",
        body: JSON.stringify(editing ? { ...payload, startDate: form.startDate || null, endDate: form.endDate || null } : payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not save batch");
      setOpen(false);
      await load();
    } catch (e: any) { setFormError(e.message || "Could not save batch"); }
    setSaving(false);
  };

  const loadRoster = useCallback(async (batchId: string) => {
    setRosterLoading(true); setRosterError("");
    try {
      const res = await fetch(`/api/batches/${batchId}/students`, { credentials: "include" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not load students");
      setRoster({ enrolled: json.data?.enrolled || [], available: json.data?.available || [], capacity: json.data?.capacity ?? null });
    } catch (e: any) { setRosterError(e.message); }
    setRosterLoading(false);
  }, []);

  const openRoster = (b: Batch) => {
    setDrawerBatch(b); setDrawerTab("enrolled"); setRosterQuery(""); setSelected({}); setRosterMessage(null); setRoster({ enrolled: [], available: [], capacity: null });
    loadRoster(b._id);
  };

  const refreshAll = async (batchId: string) => {
    await loadRoster(batchId);
    setDrawerBatch((prev) => (prev ? { ...prev, enrolledCount: undefined } : prev));
    await load();
  };

  const changeRoster = async (action: "enroll" | "remove", ids: string[]) => {
    if (!drawerBatch || ids.length === 0) return;
    setRosterBusy(true); setRosterMessage(null);
    try {
      const res = await fetch(`/api/batches/${drawerBatch._id}/students`, {
        method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include",
        body: JSON.stringify({ action, studentIds: ids }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not update enrollment");
      const results: { status: string; message?: string }[] = json.data?.results || [];
      const done = results.filter((r) => r.status === "enrolled" || r.status === "removed").length;
      const skipped = results.filter((r) => r.status === "skipped");
      const failed = results.filter((r) => r.status === "failed");
      setRosterMessage({
        type: done > 0 ? "ok" : "err",
        text: `${action === "enroll" ? "Enrolled" : "Removed"}: ${done}${skipped.length ? ` · Skipped: ${skipped.length} (${skipped.map((s) => s.message).filter(Boolean).slice(0, 2).join("; ")})` : ""}${failed.length ? ` · Failed: ${failed.map((f) => f.message).filter(Boolean).slice(0, 2).join("; ")}` : ""}`,
      });
      setSelected({});
      await refreshAll(drawerBatch._id);
    } catch (e: any) { setRosterMessage({ type: "err", text: e.message || "Could not update enrollment" }); }
    setRosterBusy(false);
  };

  const rows = (drawerTab === "enrolled" ? roster.enrolled : roster.available).filter((st) => {
    if (!rosterQuery.trim()) return true;
    const q = rosterQuery.trim().toLowerCase();
    return `${st.name} ${st.email}`.toLowerCase().includes(q);
  });
  const selectedIds = Object.keys(selected).filter((id) => selected[id]);
  const drawerHasCapacity = drawerBatch?.capacity ? (roster.enrolled.length < drawerBatch.capacity) : true;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow"><Layers className="h-3.5 w-3.5" /> Blockchain 8.0 · Academics</p>
          <h2 className="mt-1.5 font-display text-[1.7rem] font-extrabold tracking-[-0.03em] text-primary">Batches</h2>
          <p className="mt-1 text-sm text-muted">Create Blockchain 8.0 batches, assign mentors and manage student enrollment.</p>
        </div>
        <Button onClick={openCreate}><Plus className="h-4 w-4" /> New batch</Button>
      </div>

      <div className="card flex flex-wrap items-center gap-3 p-4">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input className="input pl-9" placeholder="Search by batch name or code..." value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search batches" />
        </div>
        <select className="input w-auto min-w-[160px]" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label="Filter by status">
          <option value="">All statuses</option>
          <option value="planned">Planned</option>
          <option value="active">Active</option>
          <option value="completed">Completed</option>
          <option value="archived">Archived</option>
        </select>
      </div>

      {error && <p role="alert" className="rounded-xl bg-[#DC4545]/10 px-4 py-3 text-sm text-[#B42323]">{error}</p>}

      <Card>
        {loading ? <Spinner /> : filtered.length === 0 ? (
          <EmptyState title={items.length === 0 ? "No batches yet" : "No batches match your filters"} description={items.length === 0 ? "Create the first Blockchain 8.0 batch to start enrolling students." : "Try a different search or status."} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted">
                  <th className="py-3 pr-3">Batch</th><th className="px-2">Schedule</th><th className="px-2">Mentor</th><th className="px-2">Students</th><th className="px-2">Dates</th><th className="px-2">Status</th><th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((b) => {
                  const capacity = b.capacity;
                  const count = b.enrolledCount ?? 0;
                  return (
                    <tr key={b._id} className="border-b border-border/50 align-middle">
                      <td className="py-3 pr-3">
                        <p className="font-semibold text-primary">{b.name}</p>
                        <p className="text-xs text-muted">{b.code}</p>
                      </td>
                      <td className="px-2 text-xs text-muted">
                        {b.schedule ? <span className="block">{b.schedule}</span> : <span className="block">—</span>}
                        {b.shift && <span className="mt-0.5 inline-flex items-center gap-1"><Clock className="h-3 w-3" /> {b.shift}</span>}
                      </td>
                      <td className="px-2 text-xs text-muted">{(b.mentorIds || []).length ? b.mentorIds.map((m) => m.name).join(", ") : "Unassigned"}</td>
                      <td className="px-2 tabular-nums">{count}{capacity ? ` / ${capacity}` : ""}</td>
                      <td className="px-2 text-xs text-muted">{b.startDate ? new Date(b.startDate).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—"}</td>
                      <td className="px-2"><Badge status={b.status}>{b.status}</Badge></td>
                      <td className="whitespace-nowrap py-3 text-right">
                        <button className="btn btn-ghost btn-sm mr-1" onClick={() => openRoster(b)}><Users className="h-3.5 w-3.5" /> Students</button>
                        <button className="btn btn-ghost btn-sm mr-1" onClick={() => openEdit(b)} aria-label={`Edit ${b.name}`}><Pencil className="h-3.5 w-3.5" /></button>
                        {b.status !== "archived" && (
                          <button className="btn btn-ghost btn-sm text-[#B42323]" onClick={() => setArchiveTarget(b)} aria-label={`Archive ${b.name}`}><Archive className="h-3.5 w-3.5" /></button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal open={open} onClose={() => setOpen(false)} title={editing ? "Edit batch" : "New Blockchain 8.0 batch"}>
        <form onSubmit={submit} className="space-y-3.5">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="batch-name">Batch name</label>
              <Input id="batch-name" required minLength={2} placeholder="e.g. Batch 01 — Evening" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div>
              <label className="label" htmlFor="batch-code">Batch code</label>
              <Input id="batch-code" required minLength={2} placeholder="e.g. BC8-2026-01" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} />
            </div>
            <div>
              <label className="label" htmlFor="batch-bootcamp">Bootcamp (required)</label>
              <Select id="batch-bootcamp" required value={form.bootcampId} onChange={(e) => setForm({ ...form, bootcampId: e.target.value })}>
                <option value="">Select bootcamp</option>
                {bootcamps.map((b) => <option key={b._id} value={b._id}>{b.name}</option>)}
              </Select>
            </div>
            <div>
              <label className="label" htmlFor="batch-campus">Campus (required)</label>
              <Select id="batch-campus" required value={form.campusId} onChange={(e) => setForm({ ...form, campusId: e.target.value })}>
                <option value="">Select campus</option>
                {campuses.map((c) => <option key={c._id} value={c._id}>{c.name}{c.city ? ` · ${c.city}` : ""}</option>)}
              </Select>
            </div>
            <div>
              <label className="label" htmlFor="batch-start">Start date</label>
              <Input id="batch-start" type="date" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} />
            </div>
            <div>
              <label className="label" htmlFor="batch-end">End date</label>
              <Input id="batch-end" type="date" value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} />
            </div>
            <div>
              <label className="label" htmlFor="batch-schedule">Schedule</label>
              <Input id="batch-schedule" placeholder="e.g. Mon, Wed, Fri" value={form.schedule} onChange={(e) => setForm({ ...form, schedule: e.target.value })} />
            </div>
            <div>
              <label className="label" htmlFor="batch-shift">Shift</label>
              <Input id="batch-shift" placeholder="05:00 PM – 11:00 PM" value={form.shift} onChange={(e) => setForm({ ...form, shift: e.target.value })} />
            </div>
            <div>
              <label className="label" htmlFor="batch-capacity">Capacity</label>
              <Input id="batch-capacity" type="number" min={1} max={1000} value={form.capacity} onChange={(e) => setForm({ ...form, capacity: Number(e.target.value) })} />
            </div>
            <div>
              <label className="label" htmlFor="batch-status">Status</label>
              <Select id="batch-status" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                <option value="planned">Planned</option><option value="active">Active</option><option value="completed">Completed</option>
                {editing && <option value="archived">Archived</option>}
              </Select>
            </div>
          </div>
          <div>
            <label className="label" htmlFor="batch-description">Description (optional)</label>
            <Textarea id="batch-description" className="min-h-[70px]" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </div>
          <fieldset>
            <legend className="label">Assigned mentors</legend>
            <div className="grid max-h-32 gap-1.5 overflow-y-auto rounded-xl border border-border p-2.5 sm:grid-cols-2">
              {mentors.length === 0 ? <p className="text-xs text-muted">No active mentor accounts yet. Create a mentor in Users &amp; Roles first.</p> : mentors.map((m) => (
                <label key={m._id} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-light-blue/50">
                  <input type="checkbox" checked={form.mentorIds.includes(m._id)} onChange={() => toggleMentor(m._id)} className="h-4 w-4 accent-[#08745B]" />
                  <span className="truncate">{m.name}</span>
                </label>
              ))}
            </div>
          </fieldset>
          {formError && <p role="alert" className="flex items-start gap-2 rounded-xl bg-[#DC4545]/10 px-3 py-2 text-sm text-[#B42323]"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />{formError}</p>}
          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <button type="button" className="btn btn-secondary" onClick={() => setOpen(false)} disabled={saving}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? "Saving…" : editing ? "Save changes" : "Create batch"}</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={!!archiveTarget}
        onClose={() => setArchiveTarget(null)}
        title="Archive this batch?"
        description={<span><strong className="text-primary">{archiveTarget?.name}</strong> will be hidden from active batch lists. Enrollment, attendance and academic history stay in the database.</span>}
        confirmLabel="Archive batch"
        tone="warning"
        onConfirm={async () => {
          if (!archiveTarget) return;
          const res = await fetch(`/api/batches/${archiveTarget._id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify({ archive: true }) });
          const json = await res.json();
          if (!res.ok) throw new Error(json.error || "Could not archive batch");
          await load();
        }}
      />

      <Drawer
        open={!!drawerBatch}
        onClose={() => setDrawerBatch(null)}
        title={drawerBatch?.name || "Batch"}
        subtitle={`${drawerBatch?.code || ""} · ${roster.enrolled.length} enrolled${drawerBatch?.capacity ? ` / ${drawerBatch.capacity} capacity` : ""}`}
        widthClass="max-w-2xl"
      >
        <div className="space-y-4">
          <div className="flex gap-1 rounded-xl bg-bg p-1">
            <button className={`flex-1 rounded-lg px-3 py-2 text-sm font-semibold ${drawerTab === "enrolled" ? "bg-card text-primary shadow-sm" : "text-muted"}`} onClick={() => { setDrawerTab("enrolled"); setSelected({}); setRosterMessage(null); }}>
              Enrolled ({roster.enrolled.length})
            </button>
            <button className={`flex-1 rounded-lg px-3 py-2 text-sm font-semibold ${drawerTab === "add" ? "bg-card text-primary shadow-sm" : "text-muted"}`} onClick={() => { setDrawerTab("add"); setSelected({}); setRosterMessage(null); }}>
              <UserRound className="mr-1 inline h-4 w-4" /> Add / transfer students
            </button>
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input className="input pl-9" placeholder="Search students by name or email..." value={rosterQuery} onChange={(e) => setRosterQuery(e.target.value)} aria-label="Search students" />
          </div>

          {rosterMessage && (
            <p role={rosterMessage.type === "err" ? "alert" : "status"} className={`flex items-start gap-2 rounded-xl px-3.5 py-2.5 text-xs ${rosterMessage.type === "ok" ? "bg-[#16A36A]/10 text-[#08745B]" : "bg-[#DC4545]/10 text-[#B42323]"}`}>
              {rosterMessage.type === "ok" ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> : <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />} {rosterMessage.text}
            </p>
          )}

          {drawerBatch?.status === "archived" && <p className="rounded-xl bg-[#F5C45E]/15 px-3.5 py-2.5 text-xs text-[#96600F]"><Ban className="mr-1 inline h-3.5 w-3.5" /> This batch is archived. Restore it from Edit to change enrollment.</p>}

          {rosterLoading ? <Spinner /> : rosterError ? <p role="alert" className="text-sm text-[#B42323]">{rosterError}</p> : rows.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted">
              {drawerTab === "enrolled" ? "No students enrolled in this batch yet." : "No other active students available to add."}
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <button className="btn btn-ghost btn-sm" onClick={() => setSelected(Object.fromEntries(rows.map((r) => [r._id, true])))}>Select all ({rows.length})</button>
                {selectedIds.length > 0 && <button className="btn btn-ghost btn-sm" onClick={() => setSelected({})}>Clear</button>}
                {selectedIds.length > 0 && drawerTab === "enrolled" && (
                  <button className="btn btn-sm bg-[#DC4545] text-white" disabled={rosterBusy} onClick={() => changeRoster("remove", selectedIds)}>{rosterBusy ? "Working…" : `Remove ${selectedIds.length}`}</button>
                )}
                {selectedIds.length > 0 && drawerTab === "add" && (
                  <button className="btn btn-primary btn-sm" disabled={rosterBusy || !drawerHasCapacity || drawerBatch?.status === "archived"} onClick={() => changeRoster("enroll", selectedIds)}>
                    <ArrowRightLeft className="h-3.5 w-3.5" /> {rosterBusy ? "Working…" : `Enroll / transfer ${selectedIds.length}`}
                  </button>
                )}
              </div>
              {!drawerHasCapacity && drawerTab === "add" && <p className="text-xs text-[#B42323]">This batch has reached its capacity of {drawerBatch?.capacity}.</p>}
              <div className="max-h-[26rem] space-y-1.5 overflow-y-auto pr-1">
                {rows.map((st) => (
                  <label key={st._id} className="flex cursor-pointer items-center gap-3 rounded-xl border border-border bg-bg/40 px-3 py-2.5 hover:border-royal/30">
                    <input type="checkbox" checked={!!selected[st._id]} onChange={(e) => setSelected((sel) => ({ ...sel, [st._id]: e.target.checked }))} className="h-4 w-4 accent-[#08745B]" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-primary">{st.name}</p>
                      <p className="truncate text-xs text-muted">{st.email}</p>
                    </div>
                    {st.currentBatchId && drawerTab === "add" && <span className="shrink-0 rounded-full bg-[#F5C45E]/20 px-2 py-0.5 text-[10.5px] font-semibold text-[#96600F]">In another batch</span>}
                    <Badge status={st.status || "active"}>{st.status === "active" ? "Active" : st.status || "—"}</Badge>
                  </label>
                ))}
              </div>
            </>
          )}
        </div>
      </Drawer>
    </div>
  );
}
