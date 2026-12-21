"use client";
import { useState } from "react";
import { useResource } from "@/lib/useResource";
import { useToast } from "@/components/ui/Toast";
import { ResourceError } from "@/components/ui/ResourceError";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Badge } from "@/components/ui/Badge";
import { Spinner, EmptyState } from "@/components/ui/Spinner";
export default function InventoryPage() {
  const { items, loading, error, reload, create, remove } = useResource<any>("/api/inventory");
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: "", category: "", serialNumber: "", status: "available" });
  const submit = async (e: React.FormEvent) => { e.preventDefault(); try { await create(form); setOpen(false); setForm({ name: "", category: "", serialNumber: "", status: "available" }); } catch (err: any) { toast.error(err.message); } };
  return (
    <div className="space-y-6">
      <ResourceError error={error} onRetry={reload} />
      <div className="flex items-center justify-between"><h2 className="text-2xl font-bold text-primary">Inventory</h2><Button onClick={() => setOpen(true)}>+ New Item</Button></div>
      <Card>{loading ? <Spinner /> : items.length === 0 ? <EmptyState title="No items" /> : (<table className="w-full text-sm"><thead><tr className="text-left text-muted border-b border-border"><th className="py-2">Name</th><th>Category</th><th>Serial</th><th>Status</th><th></th></tr></thead><tbody>{items.map((i) => (<tr key={i._id} className="border-b border-border/50"><td className="py-2 text-primary">{i.name}</td><td>{i.category}</td><td>{i.serialNumber || "—"}</td><td><Badge status={i.status}>{i.status}</Badge></td><td className="text-right"><button className="text-danger text-xs" onClick={() => { if (confirm("Delete?")) remove(i._id).catch((e) => toast.error(e.message)); }}>Delete</button></td></tr>))}</tbody></table>)}</Card>
      <Modal open={open} onClose={() => setOpen(false)} title="New Item">
        <form onSubmit={submit} className="space-y-3">
          <Input placeholder="Enter name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <Input placeholder="Enter category" required value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} />
          <Input placeholder="Enter serial number" value={form.serialNumber} onChange={(e) => setForm({ ...form, serialNumber: e.target.value })} />
          <select className="input" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}><option value="available">Available</option><option value="repair">Repair</option><option value="retired">Retired</option></select>
          <Button type="submit" className="w-full">Create</Button>
        </form>
      </Modal>
    </div>
  );
}