"use client";
import { useState, useEffect } from "react";
import { useResource } from "@/lib/useResource";
import { useToast } from "@/components/ui/Toast";
import { ResourceError } from "@/components/ui/ResourceError";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Badge } from "@/components/ui/Badge";
import { Spinner, EmptyState } from "@/components/ui/Spinner";
export default function CertificatesPage() {
  const { items, loading, error, reload, create, update } = useResource<any>("/api/certificates");
  const toast = useToast();
  const [students, setStudents] = useState<any[]>([]);
  const [batches, setBatches] = useState<any[]>([]);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ studentId: "", batchId: "", title: "Certificate of Completion", overrideReason: "" });
  useEffect(() => { fetch("/api/users?role=student&status=active&limit=100", { credentials: "include" }).then((r) => r.json()).then((j) => setStudents(j.data?.items || [])); fetch("/api/batches", { credentials: "include" }).then((r) => r.json()).then((j) => setBatches(j.data?.items || [])); }, []);
  const submit = async (e: React.FormEvent) => { e.preventDefault(); try { await create({ ...form, overrideReason: form.overrideReason.trim() || undefined }); setOpen(false); setForm({ studentId: "", batchId: "", title: "Certificate of Completion", overrideReason: "" }); toast.success("Certificate issued."); } catch (err: any) { toast.error(err.message); } };
  return (
    <div className="space-y-6">
      <ResourceError error={error} onRetry={reload} />
      <div className="flex items-center justify-between"><h2 className="text-2xl font-bold text-primary">Certificates</h2><Button onClick={() => setOpen(true)}>+ Issue Certificate</Button></div>
      <Card>{loading ? <Spinner /> : items.length === 0 ? <EmptyState title="No certificates" /> : (<table className="w-full text-sm"><thead><tr className="text-left text-muted border-b border-border"><th className="py-2">Certificate ID</th><th>Student</th><th>Title</th><th>Revoked</th><th></th></tr></thead><tbody>{items.map((c) => (<tr key={c._id} className="border-b border-border/50"><td className="py-2 text-primary">{c.certificateId}</td><td>{c.studentId?.name || c.studentId?.email || "—"}</td><td>{c.title}</td><td><Badge status={c.revoked ? "rejected" : "active"}>{c.revoked ? "Revoked" : "Valid"}</Badge></td><td className="text-right">{!c.revoked && <button className="text-danger text-xs" onClick={() => { if (!window.confirm("Revoke this certificate? Verification will show it as revoked.")) return; update(c._id, { revoked: true, revokedReason: "Revoked by HR" }).then(() => toast.success("Certificate revoked.")).catch((e) => toast.error(e.message)); }}>Revoke</button>}</td></tr>))}</tbody></table>)}</Card>
      <Modal open={open} onClose={() => setOpen(false)} title="Issue Certificate">
        <form onSubmit={submit} className="space-y-3">
          <select className="input" value={form.studentId} onChange={(e) => setForm({ ...form, studentId: e.target.value })} required><option value="">Select a student</option>{students.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}</select>
          <select className="input" value={form.batchId} onChange={(e) => setForm({ ...form, batchId: e.target.value })} required><option value="">Select a batch</option>{batches.map((b) => <option key={b._id} value={b._id}>{b.name}</option>)}</select>
          <Input placeholder="Override reason (only if attendance under 75% / not enrolled)" value={form.overrideReason} onChange={(e) => setForm({ ...form, overrideReason: e.target.value })} />
          <Input placeholder="Enter a title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          <Button type="submit" className="w-full">Issue</Button>
        </form>
      </Modal>
    </div>
  );
}