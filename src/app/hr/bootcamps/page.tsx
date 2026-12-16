"use client";
import { useState } from "react";
import { useResource } from "@/lib/useResource";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Badge } from "@/components/ui/Badge";
import { Spinner, EmptyState } from "@/components/ui/Spinner";
export default function BootcampsPage() {
  const { items, loading, create, update, remove } = useResource<any>("/api/bootcamps");
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: "", slug: "", description: "", durationWeeks: 12, status: "draft" });
  const submit = async (e: React.FormEvent) => { e.preventDefault(); try { await create(form); setOpen(false); setForm({ name: "", slug: "", description: "", durationWeeks: 12, status: "draft" }); } catch (err: any) { alert(err.message); } };
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between"><h2 className="text-2xl font-bold text-primary">Bootcamps</h2><Button onClick={() => setOpen(true)}>+ New Bootcamp</Button></div>
      <Card>{loading ? <Spinner /> : items.length === 0 ? <EmptyState title="No bootcamps" /> : (<table className="w-full text-sm"><thead><tr className="text-left text-muted border-b border-border"><th className="py-2">Name</th><th>Slug</th><th>Status</th><th>Duration</th><th></th></tr></thead><tbody>{items.map((b) => (<tr key={b._id} className="border-b border-border/50"><td className="py-2 text-primary">{b.name}</td><td>{b.slug}</td><td><Badge status={b.status}>{b.status}</Badge></td><td>{b.durationWeeks} wks</td><td className="text-right space-x-2"><button className="text-royal text-xs" onClick={() => update(b._id, { status: b.status === "published" ? "draft" : "published" }).catch((e) => alert(e.message))}>{b.status === "published" ? "Unpublish" : "Publish"}</button><button className="text-danger text-xs" onClick={() => { if (confirm("Delete?")) remove(b._id).catch((e) => alert(e.message)); }}>Delete</button></td></tr>))}</tbody></table>)}</Card>
      <Modal open={open} onClose={() => setOpen(false)} title="New Bootcamp">
        <form onSubmit={submit} className="space-y-3">
          <Input placeholder="Name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value, slug: e.target.value.toLowerCase().replace(/\s+/g, "-") })} />
          <Input placeholder="Slug" required value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value })} />
          <textarea className="input min-h-[80px]" placeholder="Description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          <Input placeholder="Duration weeks" type="number" value={form.durationWeeks} onChange={(e) => setForm({ ...form, durationWeeks: Number(e.target.value) })} />
          <select className="input" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}><option value="draft">Draft</option><option value="published">Published</option></select>
          <Button type="submit" className="w-full">Create</Button>
        </form>
      </Modal>
    </div>
  );
}