"use client";
import { useState, useEffect } from "react";
import { useResource } from "@/lib/useResource";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Spinner, EmptyState } from "@/components/ui/Spinner";

export default function MentorResults() {
  const { items, loading, create } = useResource<any>("/api/results");
  const [students, setStudents] = useState<any[]>([]);
  const [batches, setBatches] = useState<any[]>([]);
  const [form, setForm] = useState({ studentId: "", batchId: "", score: 0, maxScore: 100, type: "exam" });
  const [open, setOpen] = useState(false);

  useEffect(() => {
    fetch("/api/users?role=student").then((r) => r.json()).then((j) => setStudents(j.data?.items || []));
    fetch("/api/batches").then((r) => r.json()).then((j) => setBatches(j.data?.items || []));
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold text-primary">Results</h2>
        <Button onClick={() => setOpen(true)}>+ New Result</Button>
      </div>
      <Card>
        {loading ? <Spinner /> : items.length === 0 ? <EmptyState title="No results" /> : (
          <table className="w-full text-sm">
            <thead><tr className="text-left text-muted border-b border-border">
              <th className="py-2">Student</th><th>Type</th><th>Score</th><th>Max</th>
            </tr></thead>
            <tbody>
              {items.map((r) => (
                <tr key={r._id} className="border-b border-border/50">
                  <td className="py-2 text-primary">{r.studentId}</td>
                  <td>{r.type}</td>
                  <td>{r.score}</td>
                  <td>{r.maxScore}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setOpen(false)}>
          <div className="card w-full max-w-lg p-6" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-xl font-semibold text-primary mb-4">New Result</h2>
            <form onSubmit={async (e) => { e.preventDefault(); try { await create(form); setOpen(false); } catch (err: any) { alert(err.message); } }} className="space-y-3">
              <select className="input" value={form.studentId} onChange={(e) => setForm({ ...form, studentId: e.target.value })} required>
                <option value="">Select a student</option>
                {students.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
              </select>
              <select className="input" value={form.batchId} onChange={(e) => setForm({ ...form, batchId: e.target.value })} required>
                <option value="">Select a batch</option>
                {batches.map((b) => <option key={b._id} value={b._id}>{b.name}</option>)}
              </select>
              <select className="input" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
                <option value="quiz">Quiz</option><option value="exam">Exam</option><option value="assignment">Assignment</option><option value="project">Project</option>
              </select>
              <Input placeholder="Enter score" type="number" value={form.score} onChange={(e) => setForm({ ...form, score: Number(e.target.value) })} />
              <Input placeholder="Enter max score" type="number" value={form.maxScore} onChange={(e) => setForm({ ...form, maxScore: Number(e.target.value) })} />
              <Button type="submit" className="w-full">Create</Button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}