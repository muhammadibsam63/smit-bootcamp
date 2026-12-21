"use client";
import { useState } from "react";
import { useResource } from "@/lib/useResource";
import { useToast } from "@/components/ui/Toast";
import { ResourceError } from "@/components/ui/ResourceError";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Spinner, EmptyState } from "@/components/ui/Spinner";
export default function EventsPage() {
  const { items, loading, error, reload, create, remove } = useResource<any>("/api/events");
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ title: "", description: "", startsAt: "", location: "", audience: "all" });
  const submit = async (e: React.FormEvent) => { e.preventDefault(); try { await create(form); setOpen(false); } catch (err: any) { toast.error(err.message); } };
  return (
    <div className="space-y-6">
      <ResourceError error={error} onRetry={reload} />
      <div className="flex items-center justify-between"><h2 className="text-2xl font-bold text-primary">Events</h2><Button onClick={() => setOpen(true)}>+ New Event</Button></div>
      <Card>{loading ? <Spinner /> : items.length === 0 ? <EmptyState title="No events" /> : (<table className="w-full text-sm"><thead><tr className="text-left text-muted border-b border-border"><th className="py-2">Title</th><th>Starts</th><th>Location</th><th></th></tr></thead><tbody>{items.map((e) => (<tr key={e._id} className="border-b border-border/50"><td className="py-2 text-primary">{e.title}</td><td>{new Date(e.startsAt).toLocaleString()}</td><td>{e.location}</td><td className="text-right"><button className="text-danger text-xs" onClick={() => { if (confirm("Delete?")) remove(e._id).catch((err) => toast.error(err.message)); }}>Delete</button></td></tr>))}</tbody></table>)}</Card>
      <Modal open={open} onClose={() => setOpen(false)} title="New Event">
        <form onSubmit={submit} className="space-y-3">
          <Input placeholder="Enter a title" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          <textarea className="input min-h-[80px]" placeholder="Write a clear description..." value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          <Input placeholder="Select a date" type="datetime-local" required value={form.startsAt} onChange={(e) => setForm({ ...form, startsAt: e.target.value })} />
          <Input placeholder="Enter location" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} />
          <select className="input" value={form.audience} onChange={(e) => setForm({ ...form, audience: e.target.value })}><option value="all">All</option><option value="students">Students</option><option value="mentors">Mentors</option><option value="staff">Staff</option></select>
          <Button type="submit" className="w-full">Create</Button>
        </form>
      </Modal>
    </div>
  );
}