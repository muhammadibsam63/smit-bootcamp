"use client";
import { useResource } from "@/lib/useResource";
import { ResourceError } from "@/components/ui/ResourceError";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Spinner, EmptyState } from "@/components/ui/Spinner";
export default function SupportPage() {
  const { items, loading, error, reload } = useResource<any>("/api/support-tickets");
  return (
    <div className="space-y-6">
      <ResourceError error={error} onRetry={reload} />
      <h2 className="text-2xl font-bold text-primary">Support Tickets</h2>
      <Card>{loading ? <Spinner /> : items.length === 0 ? <EmptyState title="No tickets" /> : (<table className="w-full text-sm"><thead><tr className="text-left text-muted border-b border-border"><th className="py-2">Subject</th><th>User</th><th>Priority</th><th>Status</th></tr></thead><tbody>{items.map((t) => (<tr key={t._id} className="border-b border-border/50"><td className="py-2 text-primary">{t.subject}</td><td>{t.userId?.name || t.userId?.email || "—"}</td><td>{t.priority}</td><td><Badge status={t.status}>{t.status}</Badge></td></tr>))}</tbody></table>)}</Card>
    </div>
  );
}