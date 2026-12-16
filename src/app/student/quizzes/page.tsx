"use client";
import { useResource } from "@/lib/useResource";
import { Card } from "@/components/ui/Card";
import { Spinner, EmptyState } from "@/components/ui/Spinner";
export default function StudentQuizzes() {
  const { items, loading } = useResource<any>("/api/quizzes");
  return (<div className="space-y-6"><h2 className="text-2xl font-bold text-primary">Quizzes</h2><Card>{loading ? <Spinner /> : items.length === 0 ? <EmptyState title="No quizzes" /> : (<ul className="space-y-2">{items.map((q) => (<li key={q._id} className="text-primary">{q.title} <span className="text-xs text-muted">({q.status})</span></li>))}</ul>)}</Card></div>);
}