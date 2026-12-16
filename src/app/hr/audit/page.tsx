"use client";
import { useResource } from "@/lib/useResource";
import { Card } from "@/components/ui/Card";
import { Spinner, EmptyState } from "@/components/ui/Spinner";
export default function AuditPage() {
  const { items, loading } = useResource<any>("/api/audit-logs");
  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-bold text-primary">Audit Logs</h2>
      <Card>{loading ? <Spinner /> : items.length === 0 ? <EmptyState title="No logs" /> : (<table className="w-full text-sm"><thead><tr className="text-left text-muted border-b border-border"><th className="py-2">Action</th><th>Target</th><th>Actor</th><th>Time</th></tr></thead><tbody>{items.map((l) => (<tr key={l._id} className="border-b border-border/50"><td className="py-2 text-primary">{l.action}</td><td>{l.targetType} {l.targetId}</td><td>{l.actorId?.name || l.actorId}</td><td>{new Date(l.createdAt).toLocaleString()}</td></tr>))}</tbody></table>)}</Card>
    </div>
  );
}