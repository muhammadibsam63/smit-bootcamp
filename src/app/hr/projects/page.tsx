"use client";
import { useResource } from "@/lib/useResource";
import { ResourceError } from "@/components/ui/ResourceError";
import { Card } from "@/components/ui/Card";
import { Spinner, EmptyState } from "@/components/ui/Spinner";
export default function ProjectsPage() {
  const { items, loading, error, reload } = useResource<any>("/api/projects");
  return (
    <div className="space-y-6">
      <ResourceError error={error} onRetry={reload} />
      <h2 className="text-2xl font-bold text-primary">Projects</h2>
      <Card>{loading ? <Spinner /> : items.length === 0 ? <EmptyState title="No projects" /> : (<table className="w-full text-sm"><thead><tr className="text-left text-muted border-b border-border"><th className="py-2">Title</th><th>Student</th><th>Status</th><th>Score</th></tr></thead><tbody>{items.map((p) => (<tr key={p._id} className="border-b border-border/50"><td className="py-2 text-primary">{p.title}</td><td>{p.studentId?.name || p.studentId?.email || "—"}</td><td>{p.status}</td><td>{p.score ?? "—"}</td></tr>))}</tbody></table>)}</Card>
    </div>
  );
}