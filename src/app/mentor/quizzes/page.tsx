"use client";
import { useState, useEffect } from "react";
import { useResource } from "@/lib/useResource";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Spinner, EmptyState } from "@/components/ui/Spinner";
export default function MentorQuizzes() {
  const { items, loading, create } = useResource<any>("/api/quizzes");
  const [batches, setBatches] = useState<any[]>([]);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ batchId: "", title: "", duration: 30, totalMarks: 100, status: "draft" });
  useEffect(() => { fetch("/api/batches").then((r) => r.json()).then((j) => setBatches(j.data?.items || [])); }, []);
  const submit = async (e: React.FormEvent) => { e.preventDefault(); try { await create(form); setOpen(false); } catch (err: any) { alert(err.message); } };
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between"><h2 className="text-2xl font-bold text-primary">Quizzes</h2><Button onClick={() => setOpen(true)}>+ New Quiz</Button></div>
      <Card>{loading ? <Spinner /> : items.length === 0 ? <EmptyState title="No quizzes" /> : (<table className="w-full text-sm"><thead><tr className="text-left text-muted border-b border-border"><th className="py-2">Title</th><th>Batch</th><th>Duration</th><th>Status</th></tr></thead><tbody>{items.map((q) => (<tr key={q._id} className="border-b border-border/50"><td className="py-2 text-primary">{q.title}</td><td>{q.batchId}</td><td>{q.duration} min</td><td>{q.status}</td></tr>))}</tbody></table>)}</Card>
      <Modal open={open} onClose={() => setOpen(false)} title="New Quiz">
        <form onSubmit={submit} className="space-y-3">
          <select className="input" value={form.batchId} onChange={(e) => setForm({ ...form, batchId: e.target.value })} required><option value="">Select a batch</option>{batches.map((b) => <option key={b._id} value={b._id}>{b.name}</option>)}</select>
          <Input placeholder="Enter a title" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          <Input placeholder="Enter duration in minutes" type="number" value={form.duration} onChange={(e) => setForm({ ...form, duration: Number(e.target.value) })} />
          <Input placeholder="Enter total marks" type="number" value={form.totalMarks} onChange={(e) => setForm({ ...form, totalMarks: Number(e.target.value) })} />
          <Button type="submit" className="w-full">Create</Button>
        </form>
      </Modal>
    </div>
  );
}