"use client";
import { useState, useEffect } from "react";
import { useResource } from "@/lib/useResource";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Badge } from "@/components/ui/Badge";
import { Spinner, EmptyState } from "@/components/ui/Spinner";
export default function AssignmentsPage() {
  const { items, loading, create, remove } = useResource<any>("/api/assignments");
  const [batches, setBatches] = useState<any[]>([]);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ batchId: "", title: "", description: "", dueDate: "", maxScore: 100 });
  useEffect(() => { fetch("/api/batches").then((r) => r.json()).then((j) => setBatches(j.data?.items || [])); }, []);
  const submit = async (e: React.FormEvent) => { e.preventDefault(); try { await create(form); setOpen(false); } catch (err: any) { alert(err.message); } };
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between"><h2 className="text-2xl font-bold text-primary">Assignments</h2><Button onClick={() => setOpen(true)}>+ New Assignment</Button></div>
      <Card>{loading ? <Spinner /> : items.length === 0 ? <EmptyState title="No assignments" /> : (<table className="w-full text-sm"><thead><tr className="text-left text-muted border-b border-border"><th className="py-2">Title</th><th>Batch</th><th>Due</th><th>Status</th><th></th></tr></thead><tbody>{items.map((a) => (<tr key={a._id} className="border-b border-border/50"><td className="py-2 text-primary">{a.title}</td><td>{a.batchId}</td><td>{a.dueDate ? new Date(a.dueDate).toLocaleDateString() : "—"}</td><td><Badge status={a.status}>{a.status}</Badge></td><td className="text-right"><button className="text-danger text-xs" onClick={() => { if (confirm("Delete?")) remove(a._id).catch((e) => alert(e.message)); }}>Delete</button></td></tr>))}</tbody></table>)}</Card>
      <Modal open={open} onClose={() => setOpen(false)} title="New Assignment">
        <form onSubmit={submit} className="space-y-3">
          <select className="input" value={form.batchId} onChange={(e) => setForm({ ...form, batchId: e.target.value })} required><option value="">Select batch</option>{batches.map((b) => <option key={b._id} value={b._id}>{b.name}</option>)}</select>
          <Input placeholder="Title" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          <textarea className="input min-h-[80px]" placeholder="Description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          <Input placeholder="Due date" type="date" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} />
          <Input placeholder="Max score" type="number" value={form.maxScore} onChange={(e) => setForm({ ...form, maxScore: Number(e.target.value) })} />
          <Button type="submit" className="w-full">Create</Button>
        </form>
      </Modal>
    </div>
  );
}