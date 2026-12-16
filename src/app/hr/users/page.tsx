"use client";
import { useMemo, useState } from "react";
import { UserPlus, Search, ShieldCheck, Trash2, Ban, CheckCircle2, Copy } from "lucide-react";
import { useResource } from "@/lib/useResource";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Badge } from "@/components/ui/Badge";
import { Spinner, EmptyState } from "@/components/ui/Spinner";

const PERMISSIONS = ["users.manage", "admissions.manage", "academic.manage", "attendance.manage", "assignments.manage", "grading.manage", "certificates.manage", "finance.manage", "inventory.manage", "cms.manage", "reports.view", "audit.view", "notifications.manage"];

export default function UsersPage() {
  const { items, loading, create, update, remove } = useResource<any>("/api/users");
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: "", email: "", role: "student", permissions: [] as string[], password: "" });
  const [filterRole, setFilterRole] = useState("");
  const [q, setQ] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [temp, setTemp] = useState<{ email: string; password: string } | null>(null);

  const filtered = useMemo(() => items.filter((u) => (!filterRole || u.role === filterRole) && (u.name + " " + u.email).toLowerCase().includes(q.toLowerCase())), [items, filterRole, q]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setError(""); setSaving(true);
    try {
      const res = await create(form);
      setOpen(false);
      if (res?.tempPassword) setTemp({ email: form.email, password: res.tempPassword });
      setForm({ name: "", email: "", role: "student", permissions: [], password: "" });
    } catch (err: any) { setError(err.message); }
    setSaving(false);
  };

  const togglePerm = (p: string) => setForm((f) => ({ ...f, permissions: f.permissions.includes(p) ? f.permissions.filter((x) => x !== p) : [...f.permissions, p] }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="page-title">Users</h2>
          <p className="page-subtitle">Create accounts and assign roles. Only HR can manage users.</p>
        </div>
        <Button onClick={() => { setError(""); setOpen(true); }}><UserPlus className="h-4 w-4" /> New User</Button>
      </div>

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {["", "hr", "staff", "mentor", "student"].map((r) => (
              <button key={r} onClick={() => setFilterRole(r)} className={`rounded-lg px-3 py-1.5 text-sm font-medium capitalize transition ${filterRole === r ? "bg-royal text-white" : "border border-border text-muted hover:bg-light-blue"}`}>
                {r || "All"} <span className="opacity-70">({r ? items.filter((u) => u.role === r).length : items.length})</span>
              </button>
            ))}
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input className="input pl-9" placeholder="Search name or email..." value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search users" />
          </div>
        </div>

        <div className="mt-4">
          {loading ? <Spinner /> : filtered.length === 0 ? <EmptyState title="No users found" description="Try a different filter or create a new user." /> : (
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>User</th><th>Role</th><th>Status</th><th>Last login</th><th className="text-right">Actions</th></tr></thead>
                <tbody>
                  {filtered.map((u) => (
                    <tr key={u._id}>
                      <td>
                        <div className="flex items-center gap-3">
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-royal to-accent text-xs font-bold text-white">{u.name?.slice(0, 2).toUpperCase()}</span>
                          <div><p className="font-semibold text-primary">{u.name}</p><p className="text-xs text-muted">{u.email}</p></div>
                        </div>
                      </td>
                      <td><Badge status={u.role}>{u.role}</Badge></td>
                      <td><Badge status={u.status}>{u.status}</Badge></td>
                      <td className="whitespace-nowrap text-muted">{u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleDateString() : "—"}</td>
                      <td>
                        <div className="flex justify-end gap-1.5">
                          <button title={u.status === "active" ? "Suspend" : "Reactivate"} className="rounded-lg p-2 text-muted transition hover:bg-light-blue hover:text-royal" onClick={() => { const status = u.status === "active" ? "suspended" : "active"; update(u._id, { status }).catch((e) => alert(e.message)); }}>
                            {u.status === "active" ? <Ban className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />}
                          </button>
                          <button title="Delete" className="rounded-lg p-2 text-muted transition hover:bg-red-50 hover:text-danger dark:hover:bg-red-500/10" onClick={() => { if (confirm(`Delete ${u.name}?`)) remove(u._id).catch((e) => alert(e.message)); }}>
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </Card>

      <Modal open={open} onClose={() => setOpen(false)} title="Create User">
        <form onSubmit={submit} className="space-y-4">
          <div><label className="label">Full name</label><Input placeholder="e.g. Ayesha Khan" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
          <div><label className="label">Email</label><Input placeholder="user@example.com" type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
          <div>
            <label className="label">Role</label>
            <div className="grid grid-cols-3 gap-2">
              {["staff", "mentor", "student"].map((r) => (
                <button type="button" key={r} onClick={() => setForm({ ...form, role: r })} className={`rounded-xl border px-3 py-2 text-sm font-semibold capitalize transition ${form.role === r ? "border-royal bg-light-blue text-royal" : "border-border text-muted hover:bg-light-blue/50"}`}>{r}</button>
              ))}
            </div>
          </div>
          {form.role !== "student" && (
            <div>
              <label className="label flex items-center gap-1.5"><ShieldCheck className="h-4 w-4 text-royal" /> Permissions</label>
              <div className="grid max-h-40 grid-cols-1 gap-1.5 overflow-y-auto rounded-xl border border-border p-3 sm:grid-cols-2">
                {PERMISSIONS.map((p) => (
                  <label key={p} className="flex cursor-pointer items-center gap-2 text-xs text-primary">
                    <input type="checkbox" checked={form.permissions.includes(p)} onChange={() => togglePerm(p)} className="accent-[var(--color-royal)]" /> {p}
                  </label>
                ))}
              </div>
            </div>
          )}
          <div><label className="label">Password <span className="font-normal text-muted">(optional — leave blank to generate)</span></label><Input placeholder="Min 10 chars, upper, lower, number" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></div>
          {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">{error}</p>}
          <Button type="submit" className="w-full" loading={saving}>Create User</Button>
        </form>
      </Modal>

      <Modal open={!!temp} onClose={() => setTemp(null)} title="User created">
        {temp && (
          <div className="space-y-4">
            <p className="text-sm text-muted">Share this temporary password with <span className="font-semibold text-primary">{temp.email}</span>. It will not be shown again.</p>
            <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-bg px-4 py-3">
              <code className="text-sm font-bold text-royal">{temp.password}</code>
              <button className="btn btn-secondary btn-sm" onClick={() => navigator.clipboard?.writeText(temp.password)}><Copy className="h-3.5 w-3.5" /> Copy</button>
            </div>
            <Button className="w-full" onClick={() => setTemp(null)}>Done</Button>
          </div>
        )}
      </Modal>
    </div>
  );
}
