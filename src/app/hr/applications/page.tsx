"use client";
import { useState } from "react";
import { useResource } from "@/lib/useResource";
import { useToast } from "@/components/ui/Toast";
import { ResourceError } from "@/components/ui/ResourceError";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Spinner, EmptyState } from "@/components/ui/Spinner";
const STATUSES = ["submitted","under_review","document_verification","shortlisted","test_scheduled","test_completed","interview_scheduled","interview_completed","accepted","waitlisted","rejected","enrolled"];
export default function ApplicationsPage() {
  const { items, loading, error, reload, update } = useResource<any>("/api/applications");
  const toast = useToast();
  const [filter, setFilter] = useState("");
  const filtered = filter ? items.filter((a) => a.status === filter) : items;
  return (
    <div className="space-y-6">
      <ResourceError error={error} onRetry={reload} />
      <h2 className="text-2xl font-bold text-primary">Applications</h2>
      <div className="flex flex-wrap gap-2">
        <button onClick={() => setFilter("")} className={`px-3 py-1 rounded-lg text-sm border border-border ${filter === "" ? "bg-light-blue text-royal" : ""}`}>All</button>
        {STATUSES.map((s) => (<button key={s} onClick={() => setFilter(s)} className={`px-3 py-1 rounded-lg text-sm border border-border ${filter === s ? "bg-light-blue text-royal" : ""}`}>{s}</button>))}
      </div>
      <Card>{loading ? <Spinner /> : filtered.length === 0 ? <EmptyState title="No applications" /> : (<div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="text-left text-muted border-b border-border"><th className="py-2">Ref</th><th>Name</th><th>Email</th><th>Status</th><th></th></tr></thead><tbody>{filtered.map((a) => (<tr key={a._id} className="border-b border-border/50"><td className="py-2">{a.reference}</td><td className="text-primary">{a.applicantName}</td><td>{a.applicantEmail}</td><td><Badge status={a.status}>{a.status}</Badge></td><td className="text-right"><select className="input text-xs py-1" value={a.status} onChange={(e) => update(a._id, { status: e.target.value }).catch((err) => toast.error(err.message))}>{STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}</select></td></tr>))}</tbody></table></div>)}</Card>
    </div>
  );
}