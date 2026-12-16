"use client";
import { useResource } from "@/lib/useResource";
import { Card } from "@/components/ui/Card";
import { Spinner, EmptyState } from "@/components/ui/Spinner";
export default function MentorBatches() {
  const { items, loading } = useResource<any>("/api/batches");
  return (<div className="space-y-6"><h2 className="text-2xl font-bold text-primary">Batches</h2><Card>{loading ? <Spinner /> : items.length === 0 ? <EmptyState title="No batches" /> : (<ul className="space-y-2">{items.map((b) => (<li key={b._id} className="text-primary">{b.name} <span className="text-xs text-muted">({b.code})</span></li>))}</ul>)}</Card></div>);
}