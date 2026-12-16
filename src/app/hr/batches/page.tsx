"use client";
import { useState, useEffect } from "react";
import { useResource } from "@/lib/useResource";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Badge } from "@/components/ui/Badge";
import { Spinner, EmptyState } from "@/components/ui/Spinner";
export default function BatchesPage() {
  const { items, loading, create, remove } = useResource<any>("/api/batches");
  const [bootcamps, setBootcamps] = useState<any[]>([]);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ bootcampId: "", name: "", code: "", startDate: "", endDate: "", status: "planned", capacity: 30 });
  useEffect(() => { fetch("/api/bootcamps").then((r) => r.json()).then((j) => setBootcamps(j.data?.items || [])); }, []);
  const submit = async (e: React.FormEvent) => { e.preventDefault(); try { await create(form); setOpen(false); } catch (err: any) { alert(err.message); } };
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between"><h2 className="text-2xl font-bold text-primary">Batches</h2><Button onClick={() => setOpen(true)}>+ New Batch</Button></div>
      <Card>{loading ? <Spinner /> : items.length === 0 ? <EmptyState title="No batches" /> : (<table className="w-full text-sm"><thead><tr className="text-left text-muted border-b border-border"><th className="py-2">Name</th><th>Code</th><th>Status</th><th>Start</th><th></th></tr></thead><tbody>{items.map((b) => (<tr key={b._id} className="border-b border-border/50"><td className="py-2 text-primary">{b.name}</td><td>{b.code}</td><td><Badge status={b.status}>{b.status}</Badge></td><td>{b.startDate ? new Date(b.startDate).toLocaleDateString() : "—"}</td><td className="text-right"><button className="text-danger text-xs" onClick={() => { if (confirm("Delete?")) remove(b._id).catch((e) => alert(e.message)); }}>Delete</button></td></tr>))}</tbody></table>)}</Card>
      <Modal open={open} onClose={() => setOpen(false)} title="New Batch">
        <form onSubmit={submit} className="space-y-3">
          <select className="input" value={form.bootcampId} onChange={(e) => setForm({ ...form, bootcampId: e.target.value })} required><option value="">Select bootcamp</option>{bootcamps.map((b) => <option key={b._id} value={b._id}>{b.name}</option>)}</select>
          <Input placeholder="Name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <Input placeholder="Code" required value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} />
          <Input placeholder="Start date" type="date" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} />
          <Input placeholder="End date" type="date" value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} />
          <select className="input" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}><option value="planned">Planned</option><option value="active">Active</option><option value="completed">Completed</option></select>
          <Button type="submit" className="w-full">Create</Button>
        </form>
      </Modal>
    </div>
  );
}