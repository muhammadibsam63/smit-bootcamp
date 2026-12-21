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
export default function AnnouncementsPage() {
  const { items, loading, error, reload, create } = useResource<any>("/api/announcements");
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ title: "", body: "", audience: "all" });
  const submit = async (e: React.FormEvent) => { e.preventDefault(); try { await create(form); setOpen(false); setForm({ title: "", body: "", audience: "all" }); } catch (err: any) { toast.error(err.message); } };
  return (
    <div className="space-y-6">
      <ResourceError error={error} onRetry={reload} />
      <div className="flex items-center justify-between"><h2 className="text-2xl font-bold text-primary">Announcements</h2><Button onClick={() => setOpen(true)}>+ New</Button></div>
      <Card>{loading ? <Spinner /> : items.length === 0 ? <EmptyState title="No announcements" /> : (<div className="space-y-3">{items.map((a) => (<div key={a._id} className="border-b border-border/50 pb-3"><p className="font-semibold text-primary">{a.title}</p><p className="text-sm text-muted mt-1">{a.body}</p><p className="text-xs text-muted mt-1">Audience: {a.audience}</p></div>))}</div>)}</Card>
      <Modal open={open} onClose={() => setOpen(false)} title="New Announcement">
        <form onSubmit={submit} className="space-y-3">
          <Input placeholder="Enter a title" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          <textarea className="input min-h-[100px]" placeholder="Write the message..." required value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} />
          <select className="input" value={form.audience} onChange={(e) => setForm({ ...form, audience: e.target.value })}><option value="all">All</option><option value="students">Students</option><option value="mentors">Mentors</option><option value="staff">Staff</option><option value="hr">HR</option></select>
          <Button type="submit" className="w-full">Publish</Button>
        </form>
      </Modal>
    </div>
  );
}