"use client";
import { useResource } from "@/lib/useResource";
import { Card } from "@/components/ui/Card";
import { Spinner, EmptyState } from "@/components/ui/Spinner";
export default function StudentAnnouncements() {
  const { items, loading } = useResource<any>("/api/announcements");
  return (<div className="space-y-6"><h2 className="text-2xl font-bold text-primary">Announcements</h2><Card>{loading ? <Spinner /> : items.length === 0 ? <EmptyState title="No announcements" /> : (<div className="space-y-3">{items.map((a) => (<div key={a._id} className="border-b border-border/50 pb-3"><p className="font-semibold text-primary">{a.title}</p><p className="text-sm text-muted mt-1">{a.body}</p></div>))}</div>)}</Card></div>);
}