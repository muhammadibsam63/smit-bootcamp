"use client";
import { useResource } from "@/lib/useResource";
import { Card } from "@/components/ui/Card";
import { Spinner, EmptyState } from "@/components/ui/Spinner";
export default function StaffStudents() {
  const { items, loading } = useResource<any>("/api/users?role=student");
  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-bold text-primary">Students</h2>
      <Card>{loading ? <Spinner /> : items.length === 0 ? <EmptyState title="No students" /> : (<table className="w-full text-sm"><thead><tr className="text-left text-muted border-b border-border"><th className="py-2">Name</th><th>Email</th><th>Status</th></tr></thead><tbody>{items.map((u) => (<tr key={u._id} className="border-b border-border/50"><td className="py-2 text-primary">{u.name}</td><td>{u.email}</td><td>{u.status}</td></tr>))}</tbody></table>)}</Card>
    </div>
  );
}