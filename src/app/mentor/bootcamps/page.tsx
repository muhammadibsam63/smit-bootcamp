"use client";
import { useResource } from "@/lib/useResource";
import { Card } from "@/components/ui/Card";
import { Spinner, EmptyState } from "@/components/ui/Spinner";
export default function MentorBootcamps() {
  const { items, loading } = useResource<any>("/api/bootcamps");
  return (<div className="space-y-6"><h2 className="text-2xl font-bold text-primary">Bootcamps</h2><Card>{loading ? <Spinner /> : items.length === 0 ? <EmptyState title="No bootcamps" /> : (<ul className="space-y-2">{items.map((b) => (<li key={b._id} className="text-primary">{b.name} <span className="text-xs text-muted">({b.status})</span></li>))}</ul>)}</Card></div>);
}