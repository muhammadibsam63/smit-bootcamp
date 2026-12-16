"use client";
import { useResource } from "@/lib/useResource";
import { Card } from "@/components/ui/Card";
import { Spinner, EmptyState } from "@/components/ui/Spinner";
export default function StudentResults() {
  const { items, loading } = useResource<any>("/api/results");
  return (<div className="space-y-6"><h2 className="text-2xl font-bold text-primary">Results</h2><Card>{loading ? <Spinner /> : items.length === 0 ? <EmptyState title="No results" /> : (<table className="w-full text-sm"><thead><tr className="text-left text-muted border-b border-border"><th className="py-2">Assessment</th><th>Score</th><th>Grade</th></tr></thead><tbody>{items.map((r) => (<tr key={r._id} className="border-b border-border/50"><td className="py-2 text-primary">{r.assessmentType}</td><td>{r.score}/{r.maxScore}</td><td>{r.grade}</td></tr>))}</tbody></table>)}</Card></div>);
}