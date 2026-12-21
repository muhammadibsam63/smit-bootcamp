"use client";
import { useState, useEffect } from "react";
import { useResource } from "@/lib/useResource";
import { useToast } from "@/components/ui/Toast";
import { ResourceError } from "@/components/ui/ResourceError";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Badge } from "@/components/ui/Badge";
import { Spinner, EmptyState } from "@/components/ui/Spinner";
export default function StipendsPage() {
  const { items, loading, error, reload, create, update } = useResource<any>("/api/stipends");
  const toast = useToast();
  const [students, setStudents] = useState<any[]>([]);
  const [batches, setBatches] = useState<any[]>([]);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ studentId: "", batchId: "", period: "", amount: 0, status: "pending" });
  useEffect(() => { fetch("/api/users?role=student&status=active&limit=100", { credentials: "include" }).then((r) => r.json()).then((j) => setStudents(j.data?.items || [])); fetch("/api/batches", { credentials: "include" }).then((r) => r.json()).then((j) => setBatches(j.data?.items || [])); }, []);
  const [saving, setSaving] = useState(false);
  const submit = async (e: React.FormEvent) => { e.preventDefault(); if (saving) return; setSaving(true); try { await create(form); setOpen(false); setForm({ studentId: "", batchId: "", period: "", amount: 0, status: "pending" }); toast.success("Stipend created."); } catch (err: any) { toast.error(err.message); } setSaving(false); };
  return (
    <div className="space-y-6">
      <ResourceError error={error} onRetry={reload} />
      <div className="flex items-center justify-between"><h2 className="text-2xl font-bold text-primary">Stipends</h2><Button onClick={() => setOpen(true)}>+ New</Button></div>
      <Card>{loading ? <Spinner /> : items.length === 0 ? <EmptyState title="No stipends" /> : (<table className="w-full text-sm"><thead><tr className="text-left text-muted border-b border-border"><th className="py-2">Student</th><th>Period</th><th>Amount</th><th>Status</th><th></th></tr></thead><tbody>{items.map((s) => (<tr key={s._id} className="border-b border-border/50"><td className="py-2 text-primary">{s.studentId?.name || s.studentId?.email || "—"}</td><td>{s.period}</td><td>{s.amount}</td><td><Badge status={s.status}>{s.status}</Badge></td><td className="text-right">{s.status !== "paid" && <button className="text-success text-xs" onClick={() => update(s._id, { status: "paid", paidAt: new Date() }).catch((e) => toast.error(e.message))}>Mark Paid</button>}</td></tr>))}</tbody></table>)}</Card>
      <Modal open={open} onClose={() => setOpen(false)} title="New Stipend">
        <form onSubmit={submit} className="space-y-3">
          <select className="input" value={form.studentId} onChange={(e) => setForm({ ...form, studentId: e.target.value })} required><option value="">Select a student</option>{students.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}</select>
          <select className="input" value={form.batchId} onChange={(e) => setForm({ ...form, batchId: e.target.value })} required><option value="">Select a batch</option>{batches.map((b) => <option key={b._id} value={b._id}>{b.name}</option>)}</select>
          <Input required pattern="\d{4}-\d{2}" placeholder="Period (e.g. 2026-01)" value={form.period} onChange={(e) => setForm({ ...form, period: e.target.value })} />
          <Input required min={1} placeholder="Enter amount" type="number" value={form.amount} onChange={(e) => setForm({ ...form, amount: Number(e.target.value) })} />
          <Button type="submit" className="w-full" disabled={saving}>{saving ? "Creating…" : "Create"}</Button>
        </form>
      </Modal>
    </div>
  );
}