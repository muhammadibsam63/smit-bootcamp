"use client";
import { useResource } from "@/lib/useResource";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Spinner, EmptyState } from "@/components/ui/Spinner";
export default function StaffApplications() {
  const { items, loading, update } = useResource<any>("/api/applications");
  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-bold text-primary">Applications</h2>
      <Card>{loading ? <Spinner /> : items.length === 0 ? <EmptyState title="No applications" /> : (<table className="w-full text-sm"><thead><tr className="text-left text-muted border-b border-border"><th className="py-2">Ref</th><th>Name</th><th>Status</th><th></th></tr></thead><tbody>{items.map((a) => (<tr key={a._id} className="border-b border-border/50"><td className="py-2">{a.reference}</td><td className="text-primary">{a.applicantName}</td><td><Badge status={a.status}>{a.status}</Badge></td><td className="text-right"><select className="input text-xs py-1" value={a.status} onChange={(e) => update(a._id, { status: e.target.value }).catch((err) => alert(err.message))}>{["submitted","under_review","document_verification","shortlisted","accepted","rejected","waitlisted"].map((s) => <option key={s} value={s}>{s}</option>)}</select></td></tr>))}</tbody></table>)}</Card>
    </div>
  );
}