"use client";
import { useState } from "react";
import { useResource } from "@/lib/useResource";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { Spinner, EmptyState } from "@/components/ui/Spinner";

export default function MentorSubmissions() {
  const { items, loading, update } = useResource<any>("/api/submissions");
  const [grades, setGrades] = useState<Record<string, { score: string; feedback: string }>>({});

  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-bold text-primary">Submissions</h2>
      <Card>
        {loading ? <Spinner /> : items.length === 0 ? <EmptyState title="No submissions" /> : (
          <div className="space-y-4">
            {items.map((s) => (
              <div key={s._id} className="border-b border-border/50 pb-4">
                <p className="text-sm text-primary font-medium">Student: {s.studentId} · Assignment: {s.assignmentId}</p>
                <p className="text-sm text-muted mt-1">{s.content}</p>
                {s.fileUrl && <a href={s.fileUrl} className="text-royal text-xs" target="_blank">File</a>}
                <div className="flex gap-2 mt-2">
                  <Input placeholder="Enter score" value={grades[s._id]?.score || ""} onChange={(e) => setGrades({ ...grades, [s._id]: { ...grades[s._id], score: e.target.value } })} />
                  <Input placeholder="Write your feedback..." value={grades[s._id]?.feedback || ""} onChange={(e) => setGrades({ ...grades, [s._id]: { ...grades[s._id], feedback: e.target.value } })} />
                  <Button onClick={() => update(s._id, { score: Number(grades[s._id]?.score), feedback: grades[s._id]?.feedback }).catch((e) => alert(e.message))}>Grade</Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}