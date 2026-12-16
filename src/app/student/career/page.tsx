"use client";
import { useResource } from "@/lib/useResource";
import { Card } from "@/components/ui/Card";
import { Spinner, EmptyState } from "@/components/ui/Spinner";
export default function StudentCareer() {
  const { items, loading } = useResource<any>("/api/internships");
  return (<div className="space-y-6"><h2 className="text-2xl font-bold text-primary">Career & Internships</h2><Card>{loading ? <Spinner /> : items.length === 0 ? <EmptyState title="No opportunities" /> : (<ul className="space-y-2">{items.map((i) => (<li key={i._id} className="text-primary">{i.title} <span className="text-xs text-muted">({i.type})</span></li>))}</ul>)}</Card></div>);
}