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
export default function CmsPage() {
  const { items, loading, error, reload, create, update, remove } = useResource<any>("/api/cms");
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [form, setForm] = useState({ slug: "", title: "", content: "", status: "draft", seoTitle: "", seoDescription: "" });
  const submit = async (e: React.FormEvent) => { e.preventDefault(); try { if (editing) await update(editing._id, form); else await create(form); setOpen(false); setEditing(null); setForm({ slug: "", title: "", content: "", status: "draft", seoTitle: "", seoDescription: "" }); } catch (err: any) { toast.error(err.message); } };
  return (
    <div className="space-y-6">
      <ResourceError error={error} onRetry={reload} />
      <div className="flex items-center justify-between"><h2 className="text-2xl font-bold text-primary">CMS Pages</h2><Button onClick={() => { setEditing(null); setOpen(true); }}>+ New Page</Button></div>
      <Card>{loading ? <Spinner /> : items.length === 0 ? <EmptyState title="No pages" /> : (<table className="w-full text-sm"><thead><tr className="text-left text-muted border-b border-border"><th className="py-2">Slug</th><th>Title</th><th>Status</th><th></th></tr></thead><tbody>{items.map((p) => (<tr key={p._id} className="border-b border-border/50"><td className="py-2 text-primary">{p.slug}</td><td>{p.title}</td><td>{p.status}</td><td className="text-right space-x-2"><button className="text-royal text-xs" onClick={() => { setEditing(p); setForm({ slug: p.slug, title: p.title, content: p.content, status: p.status, seoTitle: p.seoTitle || "", seoDescription: p.seoDescription || "" }); setOpen(true); }}>Edit</button><button className="text-danger text-xs" onClick={() => { if (confirm("Delete?")) remove(p._id).catch((e) => toast.error(e.message)); }}>Delete</button></td></tr>))}</tbody></table>)}</Card>
      <Modal open={open} onClose={() => setOpen(false)} title={editing ? "Edit Page" : "New Page"}>
        <form onSubmit={submit} className="space-y-3">
          <Input placeholder="Enter a URL slug" required value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value })} />
          <Input placeholder="Enter a title" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          <textarea className="input min-h-[160px]" placeholder="Write the content..." value={form.content} onChange={(e) => setForm({ ...form, content: e.target.value })} />
          <select className="input" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}><option value="draft">Draft</option><option value="published">Published</option></select>
          <Input placeholder="Enter SEO title" value={form.seoTitle} onChange={(e) => setForm({ ...form, seoTitle: e.target.value })} />
          <Input placeholder="Enter SEO description" value={form.seoDescription} onChange={(e) => setForm({ ...form, seoDescription: e.target.value })} />
          <Button type="submit" className="w-full">Save</Button>
        </form>
      </Modal>
    </div>
  );
}