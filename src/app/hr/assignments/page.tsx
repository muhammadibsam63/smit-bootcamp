"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ClipboardList, Plus, Pencil, Trash2, Search, CalendarDays, Users, BookOpen, Loader2, X, CheckCircle2, AlertCircle } from "@/components/icons";
import { useResource } from "@/lib/useResource";
import { ResourceError } from "@/components/ui/ResourceError";
import { useToast } from "@/components/ui/Toast";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Badge } from "@/components/ui/Badge";
import { Spinner, EmptyState } from "@/components/ui/Spinner";

type Status = "draft" | "published" | "closed";

interface Assignment {
  _id: string;
  batchId: string;
  title: string;
  description?: string;
  dueDate?: string;
  maxScore?: number;
  status: Status;
  createdAt?: string;
}

interface Batch { _id: string; name: string; code?: string; status?: string; }

const STATUS_OPTIONS: { value: Status; label: string }[] = [
  { value: "draft", label: "Draft" },
  { value: "published", label: "Published" },
  { value: "closed", label: "Closed" },
];

const emptyForm = { batchId: "", title: "", description: "", dueDate: "", maxScore: 100, status: "published" as Status };

export default function AssignmentsPage() {
  const { items, loading, error, reload, create, update, remove } = useResource<Assignment>("/api/assignments");
  const toast = useToast();
  const [batches, setBatches] = useState<Batch[]>([]);
  const [batchesLoading, setBatchesLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Assignment | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [batchFilter, setBatchFilter] = useState<string>("");

  useEffect(() => {
    let active = true;
    fetch("/api/batches", { credentials: "include" })
      .then((r) => r.json())
      .then((j) => { if (active) setBatches(j.data?.items || j.data || []); })
      .catch(() => {})
      .finally(() => { if (active) setBatchesLoading(false); });
    return () => { active = false; };
  }, []);

  const batchMap = useMemo(() => {
    const m = new Map<string, Batch>();
    batches.forEach((b) => m.set(String(b._id), b));
    return m;
  }, [batches]);

  const batchName = useCallback((id: string) => batchMap.get(String(id))?.name || "Unknown batch", [batchMap]);

  const filtered = useMemo(() => {
    return items.filter((a) => {
      if (statusFilter && a.status !== statusFilter) return false;
      if (batchFilter && String(a.batchId) !== batchFilter) return false;
      if (q.trim()) {
        const hay = `${a.title} ${a.description || ""} ${batchName(a.batchId)}`.toLowerCase();
        if (!hay.includes(q.trim().toLowerCase())) return false;
      }
      return true;
    });
  }, [items, statusFilter, batchFilter, q, batchName]);

  const stats = useMemo(() => ({
    total: items.length,
    published: items.filter((a) => a.status === "published").length,
    draft: items.filter((a) => a.status === "draft").length,
    closed: items.filter((a) => a.status === "closed").length,
  }), [items]);

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm);
    setOpen(true);
  };

  const openEdit = (a: Assignment) => {
    setEditing(a);
    setForm({
      batchId: String(a.batchId),
      title: a.title,
      description: a.description || "",
      dueDate: a.dueDate ? new Date(a.dueDate).toISOString().slice(0, 10) : "",
      maxScore: a.maxScore ?? 100,
      status: a.status || "published",
    });
    setOpen(true);
  };

  const closeModal = () => {
    if (saving) return;
    setOpen(false);
    setEditing(null);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.batchId) { toast.error("Please select a batch."); return; }
    if (!form.title.trim()) { toast.error("Title is required."); return; }
    setSaving(true);
    try {
      const payload: any = {
        batchId: form.batchId,
        title: form.title.trim(),
        description: form.description.trim() || undefined,
        dueDate: form.dueDate || undefined,
        maxScore: Number(form.maxScore) || 100,
        status: form.status,
      };
      if (editing) {
        await update(editing._id, payload);
        toast.success("Assignment updated successfully.", "Updated");
      } else {
        await create(payload);
        toast.success("Assignment created and published to students.", "Created");
      }
      setOpen(false);
      setEditing(null);
      setForm(emptyForm);
    } catch (err: any) {
      toast.error(err?.message || "Could not save assignment.", "Error");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (a: Assignment) => {
    if (!window.confirm(`Delete "${a.title}"? Students will be notified.`)) return;
    setDeletingId(a._id);
    try {
      await remove(a._id);
      toast.success("Assignment deleted. Students have been notified.", "Deleted");
    } catch (err: any) {
      toast.error(err?.message || "Could not delete assignment.", "Error");
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <ResourceError error={error} onRetry={reload} />
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow"><ClipboardList className="h-3.5 w-3.5" /> Academics</p>
          <h2 className="mt-1.5 font-display text-[1.7rem] font-extrabold tracking-[-0.03em] text-primary">Assignments</h2>
          <p className="mt-1.5 text-sm text-muted">Create, edit and publish assignments to batches. Students see published ones.</p>
        </div>
        <Button onClick={openCreate}><Plus className="h-4 w-4" /> New Assignment</Button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: "Total", value: stats.total, tone: "bg-light-blue text-royal-dark" },
          { label: "Published", value: stats.published, tone: "bg-[#16A36A]/12 text-[#08745B]" },
          { label: "Draft", value: stats.draft, tone: "bg-gray-100 text-gray-600" },
          { label: "Closed", value: stats.closed, tone: "bg-gray-100 text-gray-600" },
        ].map((s) => (
          <div key={s.label} className="card flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-muted">{s.label}</p>
              <p className="mt-1 font-display text-2xl font-extrabold text-primary">{s.value}</p>
            </div>
            <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${s.tone}`}><ClipboardList className="h-4 w-4" /></span>
          </div>
        ))}
      </div>

      {/* Filters */}
      <Card>
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input className="input pl-9" placeholder="Search title, description or batch..." value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search assignments" />
          </div>
          <select className="input w-auto" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label="Filter by status">
            <option value="">All statuses</option>
            {STATUS_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
          <select className="input w-auto" value={batchFilter} onChange={(e) => setBatchFilter(e.target.value)} aria-label="Filter by batch">
            <option value="">All batches</option>
            {batches.map((b) => <option key={b._id} value={b._id}>{b.name}</option>)}
          </select>
        </div>

        <div className="mt-4">
          {loading ? (
            <Spinner />
          ) : filtered.length === 0 ? (
            <EmptyState title={items.length === 0 ? "No assignments yet" : "No matches"} description={items.length === 0 ? "Create your first assignment to get started." : "Try adjusting your filters."} />
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Title</th>
                    <th>Batch</th>
                    <th>Due</th>
                    <th>Max score</th>
                    <th>Status</th>
                    <th className="text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  <AnimatePresence initial={false}>
                    {filtered.map((a) => (
                      <motion.tr
                        key={a._id}
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.2 }}
                        className="border-b border-border/50"
                      >
                        <td>
                          <div className="min-w-0">
                            <p className="font-semibold text-primary">{a.title}</p>
                            {a.description && <p className="mt-0.5 line-clamp-1 text-xs text-muted">{a.description}</p>}
                          </div>
                        </td>
                        <td>
                          <span className="inline-flex items-center gap-1.5 text-sm text-muted">
                            <BookOpen className="h-3.5 w-3.5" /> {batchName(a.batchId)}
                          </span>
                        </td>
                        <td className="whitespace-nowrap text-muted">
                          <span className="inline-flex items-center gap-1.5">
                            <CalendarDays className="h-3.5 w-3.5" />
                            {a.dueDate ? new Date(a.dueDate).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—"}
                          </span>
                        </td>
                        <td className="text-muted">{a.maxScore ?? 100}</td>
                        <td><Badge status={a.status}>{a.status}</Badge></td>
                        <td>
                          <div className="flex justify-end gap-1.5">
                            <button
                              title="Edit"
                              className="rounded-lg p-2 text-muted transition hover:bg-light-blue hover:text-royal"
                              onClick={() => openEdit(a)}
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button
                              title="Delete"
                              className="rounded-lg p-2 text-muted transition hover:bg-red-50 hover:text-danger dark:hover:bg-red-500/10"
                              disabled={deletingId === a._id}
                              onClick={() => handleDelete(a)}
                            >
                              {deletingId === a._id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                            </button>
                          </div>
                        </td>
                      </motion.tr>
                    ))}
                  </AnimatePresence>
                </tbody>
              </table>
            </div>
          )}
        </div>
      </Card>

      {/* Create / Edit modal */}
      <Modal open={open} onClose={closeModal} title={editing ? "Edit Assignment" : "New Assignment"}>
        <form onSubmit={submit} className="space-y-4">
          <div>
            <label className="label">Batch</label>
            <select
              className="input"
              value={form.batchId}
              onChange={(e) => setForm({ ...form, batchId: e.target.value })}
              required
              disabled={batchesLoading}
            >
              <option value="">{batchesLoading ? "Loading batches..." : "Select a batch"}</option>
              {batches.map((b) => (
                <option key={b._id} value={b._id}>{b.name}{b.code ? ` (${b.code})` : ""}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Title</label>
            <Input placeholder="e.g. Build a Responsive Landing Page" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          </div>
          <div>
            <label className="label">Description</label>
            <textarea className="input min-h-[90px]" placeholder="Describe the assignment, deliverables and submission rules..." value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="label">Due date</label>
              <Input type="date" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} />
            </div>
            <div>
              <label className="label">Max score</label>
              <Input type="number" min={1} value={form.maxScore} onChange={(e) => setForm({ ...form, maxScore: Number(e.target.value) })} />
            </div>
            <div>
              <label className="label">Status</label>
              <select className="input" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as Status })}>
                {STATUS_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </div>
          </div>
          <p className="text-xs text-muted">
            {form.status === "published"
              ? "Published assignments are visible to all students in the selected batch and they receive a notification."
              : form.status === "draft"
              ? "Draft assignments are saved but not visible to students."
              : "Closed assignments can no longer be submitted."}
          </p>
          <div className="flex items-center gap-3 pt-1">
            <Button type="submit" className="flex-1" loading={saving}>
              {editing ? "Save changes" : "Create assignment"}
            </Button>
            <Button type="button" variant="secondary" onClick={closeModal} disabled={saving}>Cancel</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
