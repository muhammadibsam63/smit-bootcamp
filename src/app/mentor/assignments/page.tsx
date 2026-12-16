"use client";
import { useResource } from "@/lib/useResource";
import { Card } from "@/components/ui/Card";
import { Spinner, EmptyState } from "@/components/ui/Spinner";
export default function MentorAssignments() {
  const { items, loading } = useResource<any>("/api/assignments");
  return (<div className="space-y-6"><h2 className="text-2xl font-bold text-primary">Assignments</h2><Card>{loading ? <Spinner /> : items.length === 0 ? <EmptyState title="No assignments" /> : (<table className="w-full text-sm"><thead><tr className="text-left text-muted border-b border-border"><th className="py-2">Title</th><th>Batch</th><th>Due</th><th>Status</th></tr></thead><tbody>{items.map((a) => (<tr key={a._id} className="border-b border-border/50"><td className="py-2 text-primary">{a.title}</td><td>{a.batchId}</td><td>{a.dueDate ? new Date(a.dueDate).toLocaleDateString() : "—"}</td><td>{a.status}</td></tr>))}</tbody></table>)}</Card></div>);
}