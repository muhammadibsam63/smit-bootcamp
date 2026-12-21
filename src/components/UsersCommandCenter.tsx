"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  UserPlus, Search, ShieldCheck, Trash2, Ban, CheckCircle2, ChevronLeft, ChevronRight, ArrowUpDown, Eye,
  Mail, KeyRound, LogOut, UserCheck, Loader2, AlertCircle, Send, Phone, MapPin, RotateCcw, UserX, ArchiveRestore,
  BookOpen, Layers, Clock, History, Save, X,
} from "@/components/icons";
import { useToast } from "@/components/ui/Toast";
import { Drawer } from "@/components/ui/Drawer";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/Spinner";
import { PERMISSION_CATALOG } from "@/lib/permissions-catalog";
import { isForbiddenForNonHr, profilePermissionLabels, profilePermissionsForRole, resolvePermissionsForEdit } from "@/lib/role-permissions";
import { batchLabel, eligibleBatches, noBatchGuidance } from "@/lib/batch-options";

type Row = any;

const ROLE_TABS = [
  { key: "", label: "All" },
  { key: "hr", label: "HR" },
  { key: "staff", label: "Staff" },
  { key: "mentor", label: "Mentor" },
  { key: "student", label: "Student" },
];
const STATUS_TABS = [
  { key: "", label: "All users" },
  { key: "pending", label: "Pending verification" },
  { key: "active", label: "Active" },
  { key: "suspended", label: "Suspended" },
  { key: "deactivated", label: "Deactivated" },
];

function statusLabel(s: string) {
  return (s || "").replace(/_/g, " ");
}
function initials(name: string) {
  return (name || "?").split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase();
}
function fmtDate(d?: string | null) {
  if (!d) return "—";
  return new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}
function fmtDateTime(d?: string | null) {
  if (!d) return "—";
  return new Date(d).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

export function UsersCommandCenter({ initialRole = "" }: { initialRole?: string }) {
  const toast = useToast();
  const [role, setRole] = useState(initialRole);
  const [status, setStatus] = useState("");
  const [q, setQ] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [sort, setSort] = useState("createdAt");
  const [order, setOrder] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ items: Row[]; total: number; pages: number; counts: any }>({ items: [], total: 0, pages: 1, counts: {} });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [bootcamps, setBootcamps] = useState<any[]>([]);
  const [batches, setBatches] = useState<any[]>([]);
  const [campuses, setCampuses] = useState<any[]>([]);

  const [createOpen, setCreateOpen] = useState(false);
  useEffect(() => { if (typeof window !== "undefined" && new URLSearchParams(window.location.search).get("new") === "1") setCreateOpen(true); }, []);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const reload = useCallback(() => setRefreshKey((k) => k + 1), []);

  const [confirm, setConfirm] = useState<null | { kind: "suspend" | "reactivate" | "restore" | "deactivate" | "delete" | "permanent_delete" | "revoke_sessions" | "resend_verification" | "resend_invitation" | "send_password_reset"; user: Row }>(null);

  useEffect(() => {
    const t = setTimeout(() => { setDebouncedQ(q); setPage(1); }, 350);
    return () => clearTimeout(t);
  }, [q]);

  useEffect(() => {
    Promise.all([
      fetch("/api/bootcamps", { credentials: "include" }).then((r) => r.json()),
      fetch("/api/batches", { credentials: "include" }).then((r) => r.json()),
      fetch("/api/campuses", { credentials: "include" }).then((r) => r.json()),
    ]).then(([b, ba, c]) => {
      setBootcamps(b.data?.items || []);
      setBatches(ba.data?.items || []);
      setCampuses(c.data?.items || []);
    }).catch(() => {});
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true); setError("");
    const params = new URLSearchParams();
    if (role) params.set("role", role);
    if (status) params.set("status", status);
    if (debouncedQ) params.set("q", debouncedQ);
    params.set("sort", sort); params.set("order", order);
    params.set("page", String(page)); params.set("limit", "10");
    fetch(`/api/users?${params.toString()}`, { credentials: "include" })
      .then(async (r) => { const j = await r.json(); if (!r.ok) throw new Error(j.error || "Could not load users"); return j; })
      .then((j) => { if (!cancelled) setData({ items: j.data?.items || [], total: j.data?.total || 0, pages: j.data?.pages || 1, counts: j.data?.counts || {} }); })
      .catch((e) => { if (!cancelled) setError(e.message); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [role, status, debouncedQ, sort, order, page, refreshKey]);

  const [repairing, setRepairing] = useState(false);
  const repairPermissions = async () => {
    if (repairing) return;
    setRepairing(true);
    try {
      const res = await fetch("/api/users/repair-permissions", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify({}) });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not repair permissions");
      const d = json.data;
      toast.success(d.repaired === 0
        ? `All ${d.checked} account(s) already have the correct role permissions.`
        : `Permissions repaired for ${d.repaired} account(s). ${d.alreadyCorrect} already correct.`);
      reload();
    } catch (e: any) { toast.error(e.message); }
    setRepairing(false);
  };

  const counts = data.counts || {};
  const roleCounts = counts.roles || {};
  const statusCounts = counts.statuses || {};

  const runAction = async (userId: string, action: string, extra: Record<string, unknown> = {}) => {
    const res = await fetch(`/api/users/${userId}/actions`, {
      method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify({ action, ...extra }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || "Action failed");
    return json.data;
  };

  const removeRowLocally = (userId: string) => {
    setData((d) => ({ ...d, items: d.items.filter((x) => x._id !== userId), total: Math.max(0, d.total - 1) }));
    if (detailId === userId) setDetailId(null);
  };

  const onConfirm = async () => {
    if (!confirm) return;
    const { kind, user } = confirm;
    if (kind === "delete") {
      const res = await fetch(`/api/users/${user._id}`, { method: "DELETE", credentials: "include" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not remove user");
      removeRowLocally(user._id);
      toast.success(`${user.name} removed from the users list. Find them in the Deactivated tab to restore or permanently delete.`);
    } else if (kind === "permanent_delete") {
      await runAction(user._id, "permanent_delete", { confirmEmail: user.email });
      removeRowLocally(user._id);
      toast.success(`${user.name} permanently deleted.`);
    } else {
      const result = await runAction(user._id, kind);
      if (kind === "resend_verification" || kind === "resend_invitation" || kind === "send_password_reset") {
        if (result?.sent) toast.success(kind === "resend_verification" ? `New verification code sent to ${user.email}.` : kind === "resend_invitation" ? `New activation link sent to ${user.email}.` : `Password reset link sent to ${user.email}.`);
        else throw new Error(result?.error || "The email provider could not deliver the message.");
      } else if (kind === "reactivate" || kind === "restore") {
        if (status === "deactivated") removeRowLocally(user._id);
        toast.success(`${user.name} restored and is back in the users list.`);
      } else if (kind === "revoke_sessions") {
        toast.success(`${result?.revoked ?? 0} active session(s) revoked.`);
      } else if (kind === "suspend") {
        toast.success(`${user.name} was suspended and all sessions were revoked.`);
      } else if (kind === "deactivate") {
        toast.success(`${user.name} was deactivated.`);
      }
    }
    reload();
    if (detailId === user._id) setRefreshKey((k) => k + 1);
  };

  const sortBtn = (field: string, label: string) => (
    <button
      className="inline-flex items-center gap-1 font-bold uppercase tracking-[0.06em] hover:text-primary"
      onClick={() => { if (sort === field) setOrder(order === "asc" ? "desc" : "asc"); else { setSort(field); setOrder("asc"); } }}
    >
      {label} <ArrowUpDown className="h-3 w-3" />
    </button>
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="relative overflow-hidden rounded-[1.75rem] bg-gradient-to-br from-[#075B49] via-[#075B49] to-[#08745B] p-6 text-white shadow-[0_30px_70px_-30px_rgba(0,61,50,0.7)] sm:p-8">
        <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-[#08745B]/40 blur-3xl animate-blob" aria-hidden="true" />
        <div className="pointer-events-none absolute inset-0 bg-grid opacity-15" aria-hidden="true" />
        <div className="relative flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-3 py-1 text-xs font-semibold text-white/90 backdrop-blur"><ShieldCheck className="h-3.5 w-3.5" /> Identity Command Center</span>
            <h2 className="mt-3 font-display text-[1.9rem] font-extrabold tracking-[-0.03em] sm:text-[2.4rem]">Users &amp; Roles</h2>
            <p className="mt-2 max-w-2xl text-sm text-white/80">Create accounts, send real email verification codes, manage permissions and control every session. Only HR can manage accounts.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button onClick={repairPermissions} disabled={repairing} className="btn btn-white btn-sm" title="Fill missing role permissions on existing accounts and remove HR-only keys from non-HR accounts. Safe to run again.">
              {repairing ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />} {repairing ? "Repairing…" : "Repair permissions"}
            </button>
            <button onClick={() => setCreateOpen(true)} className="btn btn-white btn-sm"><UserPlus className="h-4 w-4" /> New User</button>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="card overflow-hidden">
        <div className="flex flex-col gap-4 border-b border-border p-4 sm:p-5">
          <div className="flex flex-wrap items-center gap-1.5">
            {ROLE_TABS.map((t) => (
              <button key={t.key} onClick={() => { setRole(t.key); setPage(1); }} className={`rounded-xl px-3.5 py-2 text-sm font-semibold transition ${role === t.key ? "bg-[#075B49] text-white shadow-sm" : "border border-border text-muted hover:bg-light-blue hover:text-primary"}`}>
                {t.label} <span className="opacity-70">({t.key ? roleCounts[t.key] || 0 : counts.all || 0})</span>
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex flex-wrap gap-1.5">
              {STATUS_TABS.map((t) => (
                <button key={t.key} onClick={() => { setStatus(t.key); setPage(1); }} className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition ${status === t.key ? (t.key === "deactivated" ? "bg-[#DC4545]/10 text-[#B42323] ring-1 ring-[#DC4545]/35" : "bg-light-blue text-royal-dark ring-1 ring-royal/30") : "text-muted hover:bg-light-blue/60"}`}>
                  {t.key === "deactivated" && <UserX className="h-3.5 w-3.5" />}
                  {t.label}
                  {t.key === "deactivated" && <span className="rounded-full bg-[#DC4545]/15 px-1.5 py-0.5 text-[10px] font-bold">{statusCounts.deactivated || 0}</span>}
                </button>
              ))}
            </div>
            <div className="relative ml-auto w-full sm:w-72">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <input className="input pl-9" placeholder="Search by name, email or phone..." value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search users" />
            </div>
          </div>
        </div>

        <div className="p-4 sm:p-5">
          {status === "deactivated" && (
            <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-[#DC4545]/25 bg-[#DC4545]/6 px-3.5 py-3 text-sm text-[#B42323] dark:text-[#e8a3a3]">
              <ArchiveRestore className="mt-0.5 h-4 w-4 shrink-0" />
              <p><strong>Removed accounts.</strong> These users cannot sign in and do not appear in the main list or counts. Restore them back, or permanently delete them (this cannot be undone).</p>
            </div>
          )}
          {error && <div role="alert" className="mb-4 flex items-center gap-2 rounded-xl bg-[#DC4545]/10 px-3.5 py-2.5 text-sm text-[#B42323]"><AlertCircle className="h-4 w-4 shrink-0" />{error}</div>}
          {loading ? (
            <div className="space-y-2">{[1, 2, 3, 4, 5].map((i) => <div key={i} className="skeleton h-16" />)}</div>
          ) : data.items.length === 0 ? (
            <EmptyState title={status === "deactivated" ? "No removed accounts" : "No users found"} description={status === "deactivated" ? "Accounts you remove will appear here, where you can restore or permanently delete them." : "Try a different filter, clear the search, or create a new user."} />
          ) : (
            <>
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>{sortBtn("name", "User")}</th>
                      <th>{sortBtn("role", "Role")}</th>
                      <th>Verified</th>
                      <th>{sortBtn("status", "Status")}</th>
                      <th>Bootcamp / Batch</th>
                      <th>{sortBtn("lastLoginAt", "Last login")}</th>
                      <th className="text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.items.map((u) => (
                      <tr key={u._id} className={`cursor-pointer ${u.status === "deactivated" ? "bg-[#DC4545]/[0.035] opacity-75 saturate-50" : ""}`} onClick={() => setDetailId(u._id)}>
                        <td>
                          <div className="flex items-center gap-3">
                            {u.profile?.avatarUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={u.profile.avatarUrl} alt="" className="h-10 w-10 rounded-full object-cover ring-2 ring-white shadow" />
                            ) : (
                              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#075B49] to-[#08745B] text-[11px] font-extrabold text-white shadow-sm">{initials(u.name)}</span>
                            )}
                            <div className="min-w-0">
                              <p className="truncate font-bold text-primary">{u.name}</p>
                              <p className="truncate text-xs text-muted">{u.email}</p>
                            </div>
                          </div>
                        </td>
                        <td><Badge status={u.role}>{u.role}</Badge></td>
                        <td>{u.emailVerified ? <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#16A36A]"><CheckCircle2 className="h-3.5 w-3.5" /> Verified</span> : <span className="text-xs font-medium text-muted">Not verified</span>}</td>
                        <td><Badge status={u.status}>{statusLabel(u.status)}</Badge></td>
                        <td className="max-w-[190px]">
                          <p className="truncate text-xs font-medium text-primary">{u.bootcampId?.name || "—"}</p>
                          <p className="truncate text-xs text-muted">{u.batchId?.name || u.batchId?.code || ""}</p>
                        </td>
                        <td className="whitespace-nowrap text-xs text-muted">{fmtDateTime(u.lastLoginAt)}</td>
                        <td onClick={(e) => e.stopPropagation()}>
                          <div className="flex justify-end gap-1">
                            <button title="View profile" aria-label={`View ${u.name}`} className="rounded-lg p-2 text-muted transition hover:bg-light-blue hover:text-royal" onClick={() => setDetailId(u._id)}><Eye className="h-4 w-4" /></button>
                            {u.status === "deactivated" ? (
                              <>
                                <button title="Restore account" aria-label={`Restore ${u.name}`} className="rounded-lg p-2 text-muted transition hover:bg-[#16A36A]/12 hover:text-[#16A36A]" onClick={() => setConfirm({ kind: "restore", user: u })}><RotateCcw className="h-4 w-4" /></button>
                                <button title="Permanently delete" aria-label={`Permanently delete ${u.name}`} className="rounded-lg p-2 text-[#DC4545] transition hover:bg-[#DC4545]/12" onClick={() => setConfirm({ kind: "permanent_delete", user: u })}><Trash2 className="h-4 w-4" /></button>
                              </>
                            ) : u.status === "active" ? (
                              <button title="Suspend account" aria-label={`Suspend ${u.name}`} className="rounded-lg p-2 text-muted transition hover:bg-[#F5C45E]/15 hover:text-[#96600F]" onClick={() => setConfirm({ kind: "suspend", user: u })}><Ban className="h-4 w-4" /></button>
                            ) : u.status === "suspended" || u.status === "deactivated" ? (
                              <button title="Reactivate account" aria-label={`Reactivate ${u.name}`} className="rounded-lg p-2 text-muted transition hover:bg-[#16A36A]/12 hover:text-[#16A36A]" onClick={() => setConfirm({ kind: "reactivate", user: u })}><UserCheck className="h-4 w-4" /></button>
                            ) : (
                              <button title="Resend verification email" aria-label={`Resend verification to ${u.name}`} className="rounded-lg p-2 text-muted transition hover:bg-light-blue hover:text-royal" onClick={() => setConfirm({ kind: u.status === "invited" ? "resend_invitation" : "resend_verification", user: u })}><Mail className="h-4 w-4" /></button>
                            )}
                            {u.status !== "deactivated" && (
                              <button title="Remove user" aria-label={`Delete ${u.name}`} className="rounded-lg p-2 text-muted transition hover:bg-[#DC4545]/10 hover:text-[#DC4545]" onClick={() => setConfirm({ kind: "delete", user: u })}><Trash2 className="h-4 w-4" /></button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-muted">
                <p>Showing <strong className="text-primary">{data.items.length}</strong> of <strong className="text-primary">{data.total}</strong> users</p>
                <div className="flex items-center gap-2">
                  <button className="btn btn-secondary btn-sm" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}><ChevronLeft className="h-4 w-4" /> Prev</button>
                  <span className="px-2 text-xs font-semibold">Page {page} / {data.pages}</span>
                  <button className="btn btn-secondary btn-sm" disabled={page >= data.pages} onClick={() => setPage((p) => Math.min(data.pages, p + 1))}>Next <ChevronRight className="h-4 w-4" /></button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      <CreateUserModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        bootcamps={bootcamps}
        batches={batches}
        campuses={campuses}
        onCreated={() => { reload(); }}
      />

      <UserDrawer
        userId={detailId}
        onClose={() => setDetailId(null)}
        bootcamps={bootcamps}
        batches={batches}
        campuses={campuses}
        refreshKey={refreshKey}
        onChanged={reload}
        requestAction={(kind, user) => setConfirm({ kind: kind as any, user })}
      />

      <ConfirmDialog
        open={!!confirm}
        onClose={() => setConfirm(null)}
        onConfirm={onConfirm}
        tone={confirm?.kind === "suspend" || confirm?.kind === "delete" || confirm?.kind === "permanent_delete" || confirm?.kind === "deactivate" ? "danger" : confirm?.kind === "resend_verification" || confirm?.kind === "send_password_reset" ? "primary" : "warning"}
        title={
          !confirm ? "" : confirm.kind === "permanent_delete" ? `Permanently delete ${confirm.user.name}?`
            : confirm.kind === "restore" ? `Restore ${confirm.user.name}?`
            : confirm.kind === "delete" ? `Remove ${confirm.user.name}?`
            : confirm.kind === "suspend" ? `Suspend ${confirm.user.name}?`
            : confirm.kind === "deactivate" ? `Deactivate ${confirm.user.name}?`
            : confirm.kind === "reactivate" ? `Reactivate ${confirm.user.name}?`
            : confirm.kind === "revoke_sessions" ? `Revoke all sessions for ${confirm.user.name}?`
            : confirm.kind === "resend_verification" ? `Resend verification code to ${confirm.user.name}?`
            : confirm.kind === "resend_invitation" ? `Resend activation link to ${confirm.user.name}?`
            : `Send password reset link to ${confirm.user.name}?`
        }
        description={
          !confirm ? null : (
            <div className="space-y-2">
              <div className="flex items-center gap-2 rounded-xl bg-light-blue/60 px-3 py-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-[#075B49] to-[#08745B] text-[10px] font-extrabold text-white">{initials(confirm.user.name)}</span>
                <div><p className="text-sm font-bold text-primary">{confirm.user.name}</p><p className="text-xs text-muted">{confirm.user.email} · {confirm.user.role}</p></div>
              </div>
              <p>
                {confirm.kind === "delete" && "The account will disappear from the users list and counts immediately, and all sessions will be revoked. You can restore it later from the Deactivated tab, or permanently delete it there. Attendance, academic records and audit history are preserved."}
                {confirm.kind === "permanent_delete" && "This permanently deletes the account and its sessions, verification codes, invitations and notifications. This cannot be undone. Attendance, academic records and audit history are kept for institutional records."}
                {confirm.kind === "restore" && "The account will return to the main users list and will be able to sign in again (verified accounts) or continue verification (unverified accounts)."}
                {confirm.kind === "suspend" && "The user will be signed out everywhere and cannot sign in until an HR administrator reactivates the account."}
                {confirm.kind === "deactivate" && "The account will be disabled and all sessions revoked. Records and history are kept."}
                {confirm.kind === "reactivate" && "The account will be able to sign in again. A verification code is sent instead if the email was never verified."}
                {confirm.kind === "revoke_sessions" && "Every active session (browser/device) for this user will be signed out."}
                {confirm.kind === "resend_verification" && "A fresh 6-digit code will be emailed. The previous code stops working."}
                {confirm.kind === "resend_invitation" && "A fresh single-use activation link will be emailed. The previous link stops working."}
                {confirm.kind === "send_password_reset" && "A single-use reset link (valid 30 minutes) will be emailed. Existing sessions are revoked after the password changes."}
              </p>
            </div>
          )
        }
        confirmLabel={
          !confirm ? "Confirm" : confirm.kind === "permanent_delete" ? "Permanently delete" : confirm.kind === "restore" ? "Restore account" : confirm.kind === "delete" ? "Remove user" : confirm.kind === "suspend" ? "Suspend account" : confirm.kind === "deactivate" ? "Deactivate account" : confirm.kind === "reactivate" ? "Reactivate account" : confirm.kind === "revoke_sessions" ? "Revoke sessions" : confirm.kind === "resend_verification" ? "Send new code" : confirm.kind === "resend_invitation" ? "Send new link" : "Send reset link"
        }
        requireText={confirm?.kind === "delete" || confirm?.kind === "permanent_delete" ? confirm.user.email : undefined}
      />
    </div>
  );
}

/* ----------------------------- Create modal ----------------------------- */

function CreateUserModal({
  open, onClose, bootcamps, batches, campuses, onCreated,
}: {
  open: boolean; onClose: () => void; bootcamps: any[]; batches: any[]; campuses: any[];
  onCreated: () => void;
}) {
  const toast = useToast();
  const empty = { name: "", email: "", phone: "", role: "", bootcampId: "", batchId: "", campusId: "" };
  const [form, setForm] = useState(empty);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<null | { name: string; email: string; role: string; verificationId: string; emailSent: boolean; emailError?: string }>(null);

  useEffect(() => { if (open) { setForm(empty); setError(""); setResult(null); } }, [open]);

  // Strict: only batches matching the selected bootcamp AND campus.
  const { options: filteredBatches } = useMemo(
    () => eligibleBatches(batches, form.bootcampId, form.campusId, { strict: true }),
    [batches, form.bootcampId, form.campusId]
  );
  const rolePermissionLabels = form.role ? profilePermissionLabels(form.role) : [];

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setError(""); setBusy(true);
    try {
      const res = await fetch("/api/users", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify(form) });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not create user");
      const d = json.data;
      setResult({ name: form.name, email: d.email, role: d.role, verificationId: d.verificationId, emailSent: !!d.emailSent, emailError: d.emailError });
      onCreated();
      if (d.emailSent) toast.success(`Verification code sent to ${d.email}.`);
      else toast.error(d.emailError || "Account created, but the verification email could not be delivered.");
    } catch (err: any) { setError(err.message); }
    setBusy(false);
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="Create user">
      <div className="absolute inset-0 bg-[#075B49]/50 backdrop-blur-sm" onClick={() => { if (!busy) onClose(); }} />
      <div className="relative max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-border bg-card p-6 shadow-2xl">
        <button onClick={onClose} disabled={busy} className="absolute right-4 top-4 rounded-lg p-1.5 text-muted hover:bg-light-blue hover:text-primary" aria-label="Close"><X className="h-4 w-4" /></button>
        {result ? (
          <div>
            <span className={`flex h-12 w-12 items-center justify-center rounded-2xl ${result.emailSent ? "bg-[#16A36A]/12 text-[#16A36A]" : "bg-[#DC4545]/12 text-[#DC4545]"}`}>
              {result.emailSent ? <Send className="h-5 w-5" /> : <AlertCircle className="h-5 w-5" />}
            </span>
            <h2 className="mt-4 font-display text-xl font-extrabold text-primary">{result.emailSent ? "Verification code sent" : "Email delivery failed"}</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              {result.emailSent
                ? <>Account created as <strong className="capitalize text-primary">{result.role}</strong> (pending verification). A 6-digit code was sent to <strong className="text-primary">{result.email}</strong>. The user must enter the code, then set their own password. No password is set or shown by HR.</>
                : <>The account was created as <strong className="capitalize text-primary">{result.role}</strong>, but the verification email could not be delivered.</>}
            </p>
            {!result.emailSent && (
              <div className="mt-3 rounded-xl bg-[#DC4545]/10 px-3.5 py-2.5 text-sm text-[#B42323]">
                {result.emailError || "The email provider did not accept the message."}
                <div className="mt-1 text-xs">The account stays in Pending Verification. Configure Brevo on Vercel (BREVO_API_KEY xkeysib- HTTP API key, or BREVO_SMTP_KEY + BREVO_SMTP_LOGIN for the SMTP relay) and a Brevo-verified EMAIL_FROM sender, then use “Resend verification code” on the user profile. No password or code is shown here.</div>
              </div>
            )}
            <div className="mt-5 flex justify-end">
              <button className="btn btn-primary" onClick={onClose}>Done</button>
            </div>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <div>
              <span className="inline-flex items-center gap-2 rounded-full bg-light-blue px-3 py-1 text-xs font-bold text-royal-dark"><UserPlus className="h-3.5 w-3.5" /> New account</span>
              <h2 className="mt-3 font-display text-xl font-extrabold text-primary">Create a user account</h2>
              <p className="mt-1 text-sm text-muted">HR creates the account. The user verifies their email by OTP and sets their own password.</p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="label" htmlFor="cu-name">Full Name *</label>
                <input id="cu-name" className="input" required minLength={2} placeholder="Enter full name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </div>
              <div>
                <label className="label" htmlFor="cu-email">Email Address *</label>
                <input id="cu-email" className="input" type="email" required placeholder="Enter email address" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
              </div>
              <div>
                <label className="label" htmlFor="cu-phone"><Phone className="mr-1 inline h-3.5 w-3.5" /> Phone Number</label>
                <input id="cu-phone" className="input" placeholder="Enter phone number" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              </div>
              <div className="sm:col-span-2">
                <label className="label" htmlFor="cu-role"><ShieldCheck className="mr-1 inline h-3.5 w-3.5" /> Role *</label>
                <select id="cu-role" className="input" required value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
                  <option value="">Select account role</option>
                  <option value="hr">HR</option>
                  <option value="staff">Staff</option>
                  <option value="mentor">Mentor</option>
                  <option value="student">Student</option>
                </select>
                {form.role && (
                  <div className="mt-2 rounded-xl border border-[#BFE3D6] bg-[#E9F6F1] px-3.5 py-3 dark:border-[#08745B]/40 dark:bg-[#08745B]/10" aria-live="polite">
                    <p className="text-xs font-bold text-[#075B49] dark:text-[#7FD1B9]">
                      <ShieldCheck className="mr-1 inline h-3.5 w-3.5" />
                      Permissions are assigned automatically for this role:
                    </p>
                    {form.role === "hr" ? (
                      <p className="mt-1.5 text-xs text-muted">Full access — all permissions, including scanning QR codes and managing users.</p>
                    ) : form.role === "student" ? (
                      <p className="mt-1.5 text-xs text-muted">No admin permissions. Students can only see their own attendance, assignments and results.</p>
                    ) : (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {rolePermissionLabels.map((label) => (
                          <span key={label} className="rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-[#075B49] ring-1 ring-[#BFE3D6] dark:bg-white/10 dark:text-[#A7E8D2]">{label}</span>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
              <div>
                <label className="label" htmlFor="cu-campus"><MapPin className="mr-1 inline h-3.5 w-3.5" /> Campus</label>
                <select id="cu-campus" className="input" value={form.campusId} onChange={(e) => setForm({ ...form, campusId: e.target.value, batchId: "" })}>
                  <option value="">Select campus</option>
                  {campuses.map((c) => <option key={c._id} value={c._id}>{c.name}{c.city ? ` · ${c.city}` : ""}</option>)}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="cu-bootcamp"><BookOpen className="mr-1 inline h-3.5 w-3.5" /> Bootcamp</label>
                <select id="cu-bootcamp" className="input" value={form.bootcampId} onChange={(e) => setForm({ ...form, bootcampId: e.target.value, batchId: "" })}>
                  <option value="">Select bootcamp</option>
                  {bootcamps.map((b) => <option key={b._id} value={b._id}>{b.name}</option>)}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="label" htmlFor="cu-batch"><Layers className="mr-1 inline h-3.5 w-3.5" /> Batch</label>
                <select id="cu-batch" className="input" value={form.batchId} onChange={(e) => setForm({ ...form, batchId: e.target.value })}>
                  <option value="">Select batch</option>
                  {filteredBatches.map((b) => <option key={b._id} value={b._id}>{batchLabel(b)}</option>)}
                </select>
                {filteredBatches.length === 0 && (
                  <p className="mt-1.5 text-xs text-amber-600">
                    {noBatchGuidance(bootcamps.find((b) => b._id === form.bootcampId)?.name, campuses.find((c) => c._id === form.campusId)?.name)}{" "}
                    <Link href="/hr/batches" className="font-semibold underline">Create a batch</Link>, then come back and select it here.
                  </p>
                )}
              </div>
            </div>

            {error && <p role="alert" className="flex items-start gap-2 rounded-xl bg-[#DC4545]/10 px-3 py-2 text-sm text-[#B42323]"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />{error}</p>}
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button type="button" className="btn btn-secondary" onClick={onClose} disabled={busy}>Cancel</button>
              <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} {busy ? "Creating & sending code…" : "Create user & send code"}</button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

/* ----------------------------- Detail drawer ----------------------------- */

function UserDrawer({
  userId, onClose, bootcamps, batches, campuses, refreshKey, onChanged, requestAction,
}: {
  userId: string | null; onClose: () => void; bootcamps: any[]; batches: any[]; campuses: any[];
  refreshKey: number; onChanged: () => void; requestAction: (kind: string, user: Row) => void;
}) {
  const toast = useToast();
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<any>(null);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState<any>(null);

  useEffect(() => {
    if (!userId) { setData(null); setEditing(false); return; }
    let cancelled = false;
    setLoading(true); setError("");
    fetch(`/api/users/${userId}`, { credentials: "include" })
      .then(async (r) => { const j = await r.json(); if (!r.ok) throw new Error(j.error || "Could not load profile"); return j; })
      .then((j) => { if (!cancelled) { setData(j.data); setForm(null); } })
      .catch((e) => { if (!cancelled) setError(e.message); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [userId, refreshKey]);

  const u = data?.user;
  const startEdit = () => {
    setForm({
      name: u.name, role: u.role, status: ["active", "suspended", "deactivated"].includes(u.status) ? u.status : "active", statusLocked: !["active", "suspended", "deactivated"].includes(u.status),
      bootcampId: u.bootcampId?._id || u.bootcampId || "", batchId: u.batchId?._id || u.batchId || "", campusId: u.campusId?._id || u.campusId || "",
      permissions: u.permissions || [], profile: { phone: u.profile?.phone || "", designation: u.profile?.designation || "", department: u.profile?.department || "" },
    });
    setEditing(true);
  };

  const saveEdit = async () => {
    if (!form) return;
    setSaving(true); setError("");
    try {
      const res = await fetch(`/api/users/${u._id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify(form.statusLocked ? { ...form, status: undefined, statusLocked: undefined } : { ...form, statusLocked: undefined }) });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not update user");
      toast.success("User updated.");
      setEditing(false);
      onChanged();
      const r = await fetch(`/api/users/${userId}`, { credentials: "include" }); const j = await r.json(); if (r.ok) setData(j.data);
    } catch (e: any) { setError(e.message); }
    setSaving(false);
  };

  const [quickBusy, setQuickBusy] = useState(false);
  const runQuick = async (action: "resend_verification" | "resend_invitation" | "send_password_reset" | "revoke_sessions") => {
    if (quickBusy) return; setQuickBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/users/${userId}/actions`, { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify({ action }) });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Action failed");
      if (action === "resend_verification" || action === "resend_invitation" || action === "send_password_reset") {
        if (json.data?.sent) toast.success(action === "resend_verification" ? "New verification code sent." : action === "resend_invitation" ? "New activation link sent." : "Password reset link sent.");
        else throw new Error(json.data?.error || "Email provider could not deliver the message.");
      } else toast.success(`${json.data?.revoked ?? 0} session(s) revoked.`);
      const r = await fetch(`/api/users/${userId}`, { credentials: "include" }); const j = await r.json(); if (r.ok) setData(j.data);
      onChanged();
    } catch (e: any) { setError(e.message); }
    setQuickBusy(false);
  };

  const togglePerm = (p: string) => setForm((f: any) => ({ ...f, permissions: f.permissions.includes(p) ? f.permissions.filter((x: string) => x !== p) : [...f.permissions, p] }));
  const { options: formBatches } = useMemo(() => eligibleBatches(batches, form?.bootcampId, form?.campusId), [batches, form]);
  const permGroups = useMemo(() => {
    const out: Record<string, typeof PERMISSION_CATALOG> = {};
    PERMISSION_CATALOG.forEach((p) => { (out[p.group] = out[p.group] || []).push(p); });
    return out;
  }, []);

  return (
    <Drawer
      open={!!userId}
      onClose={onClose}
      title={u ? u.name : "User profile"}
      subtitle={u ? `${u.email} · ${u.role} · ${statusLabel(u.status)}` : "Loading…"}
    >
      {loading && !u ? (
        <div className="space-y-3"><div className="skeleton h-20" /><div className="skeleton h-32" /><div className="skeleton h-40" /></div>
      ) : error && !u ? (
        <div className="rounded-xl bg-[#DC4545]/10 px-4 py-3 text-sm text-[#B42323]">{error}</div>
      ) : u ? (
        <div className="space-y-5">
          {error && <p role="alert" className="rounded-xl bg-[#DC4545]/10 px-3.5 py-2.5 text-sm text-[#B42323]">{error}</p>}

          {/* Identity card */}
          <div className="rounded-2xl border border-border bg-bg/40 p-4">
            <div className="flex items-start gap-3">
              {u.profile?.avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={u.profile.avatarUrl} alt="" className="h-14 w-14 rounded-2xl object-cover shadow" />
              ) : (
                <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#075B49] to-[#08745B] text-base font-extrabold text-white shadow">{initials(u.name)}</span>
              )}
              <div className="min-w-0 flex-1">
                <p className="font-display text-lg font-extrabold text-primary">{u.name}</p>
                <p className="truncate text-sm text-muted">{u.email}</p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <Badge status={u.role}>{u.role}</Badge>
                  <Badge status={u.status}>{statusLabel(u.status)}</Badge>
                  {u.emailVerified ? <Badge status="verified">Email verified</Badge> : <Badge status="pending">Email not verified</Badge>}
                  {u.mfaEnabled && <Badge status="active">MFA on</Badge>}
                </div>
              </div>
            </div>
            <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-border pt-3 text-sm">
              <div><dt className="text-[11px] font-semibold uppercase tracking-wide text-muted">Phone</dt><dd className="font-medium text-primary">{u.profile?.phone || "—"}</dd></div>
              <div><dt className="text-[11px] font-semibold uppercase tracking-wide text-muted">Last login</dt><dd className="font-medium text-primary">{fmtDateTime(u.lastLoginAt)}</dd></div>
              <div><dt className="text-[11px] font-semibold uppercase tracking-wide text-muted">Bootcamp</dt><dd className="font-medium text-primary">{u.bootcampId?.name || "—"}</dd></div>
              <div><dt className="text-[11px] font-semibold uppercase tracking-wide text-muted">Batch</dt><dd className="font-medium text-primary">{u.batchId?.name || "—"}</dd></div>
              <div><dt className="text-[11px] font-semibold uppercase tracking-wide text-muted">Campus</dt><dd className="font-medium text-primary">{u.campusId?.name || "—"}</dd></div>
              <div><dt className="text-[11px] font-semibold uppercase tracking-wide text-muted">Created</dt><dd className="font-medium text-primary">{fmtDate(u.createdAt)}</dd></div>
            </dl>
          </div>

          {/* Edit form / permissions */}
          {editing && form ? (
            <div className="rounded-2xl border border-royal/30 bg-light-blue/30 p-4">
              <div className="mb-3 flex items-center justify-between">
                <p className="font-display text-sm font-bold text-primary">Edit account</p>
                <button className="btn btn-ghost btn-sm" onClick={() => setEditing(false)}>Cancel</button>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div><label className="label">Name</label><input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
                <div><label className="label">Role</label>
                  <select className="input" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value, permissions: resolvePermissionsForEdit(e.target.value, form.permissions) })}>
                    {["hr", "staff", "mentor", "student"].map((r) => <option key={r} value={r}>{r}</option>)}
                  </select>
                </div>
                <div><label className="label">Status</label>
                  <select className="input" disabled={form.statusLocked} title={form.statusLocked ? "Status unlocks after email verification" : undefined} value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                    <option value="active">Active</option><option value="suspended">Suspended</option><option value="deactivated">Deactivated</option>
                  </select>
                </div>
                <div><label className="label">Campus</label>
                  <select className="input" value={form.campusId} onChange={(e) => setForm({ ...form, campusId: e.target.value, batchId: "" })}>
                    <option value="">— None —</option>{campuses.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
                  </select>
                </div>
                <div><label className="label">Bootcamp</label>
                  <select className="input" value={form.bootcampId} onChange={(e) => setForm({ ...form, bootcampId: e.target.value, batchId: "" })}>
                    <option value="">— None —</option>{bootcamps.map((b) => <option key={b._id} value={b._id}>{b.name}</option>)}
                  </select>
                </div>
                <div><label className="label">Batch</label>
                  <select className="input" value={form.batchId} onChange={(e) => setForm({ ...form, batchId: e.target.value })}>
                    <option value="">— None —</option>{formBatches.map((b) => <option key={b._id} value={b._id}>{batchLabel(b)}</option>)}
                  </select>
                  {formBatches.length === 0 && <p className="mt-1 text-xs text-amber-600">{noBatchGuidance(bootcamps.find((b) => b._id === form.bootcampId)?.name, campuses.find((c) => c._id === form.campusId)?.name)} <Link href="/hr/batches" className="font-semibold underline">Create a batch</Link>, then assign it here.</p>}
                </div>
                <div><label className="label">Phone</label><input className="input" value={form.profile.phone} onChange={(e) => setForm({ ...form, profile: { ...form.profile, phone: e.target.value } })} /></div>
                <div><label className="label">Designation</label><input className="input" value={form.profile.designation} onChange={(e) => setForm({ ...form, profile: { ...form.profile, designation: e.target.value } })} /></div>
              </div>
              {form.role === "student" ? (
                <p className="mt-4 rounded-xl border border-[#BFE3D6] bg-[#E9F6F1] px-3.5 py-3 text-xs text-muted dark:border-[#08745B]/40 dark:bg-[#08745B]/10">
                  <ShieldCheck className="mr-1 inline h-3.5 w-3.5 text-[#075B49]" />
                  Students have no admin permissions. They can only see their own attendance, assignments and results.
                </p>
              ) : form.role !== "hr" && (
                <div className="mt-4">
                  <label className="label">Permissions</label>
                  <p className="mb-2 text-[11px] text-muted">Role permissions are automatic and locked. You can add extra permissions below. QR scanning and user management are HR-only.</p>
                  <div className="max-h-56 space-y-3 overflow-y-auto rounded-xl border border-border bg-card p-3">
                    {Object.entries(permGroups).map(([group, perms]) => {
                      const visible = perms.filter((p) => !isForbiddenForNonHr(p.key));
                      if (visible.length === 0) return null;
                      return (
                      <div key={group}>
                        <p className="mb-1 text-[10px] font-bold uppercase tracking-[0.14em] text-muted">{group}</p>
                        <div className="grid gap-1 sm:grid-cols-2">
                          {visible.map((p) => {
                            const locked = profilePermissionsForRole(form.role).includes(p.key);
                            return (
                            <label key={p.key} className={`flex items-start gap-2 rounded-lg p-1.5 text-xs ${locked ? "bg-[#E9F6F1] dark:bg-[#08745B]/10" : "cursor-pointer hover:bg-light-blue/50"}`}>
                              <input type="checkbox" className="mt-0.5 accent-[#08745B]" disabled={locked} checked={locked || form.permissions.includes(p.key)} onChange={() => togglePerm(p.key)} />
                              <span><span className="font-semibold text-primary">{p.label}</span>{locked && <span className="ml-1 rounded-full bg-white px-1.5 py-0.5 text-[9px] font-bold text-[#075B49] ring-1 ring-[#BFE3D6]">AUTO</span>}<span className="block text-[10.5px] text-muted">{p.description}</span></span>
                            </label>
                            );
                          })}
                        </div>
                      </div>
                      );
                    })}
                  </div>
                </div>
              )}
              <button className="btn btn-primary btn-sm mt-4" onClick={saveEdit} disabled={saving}>
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} {saving ? "Saving…" : "Save changes"}
              </button>
            </div>
          ) : (
            <>
              {/* Permissions summary */}
              {u.role !== "hr" && (
                <div>
                  <p className="mb-2 text-xs font-bold uppercase tracking-[0.12em] text-muted">Assigned permissions</p>
                  <div className="flex flex-wrap gap-1.5">
                    {(u.permissions || []).length === 0
                      ? <span className="text-xs text-muted">{u.role === "student" ? "No admin permissions — own data only." : "No permissions stored yet. Use “Repair permissions” to apply the role profile."}</span>
                      : (u.permissions || []).map((p: string) => <span key={p} className="chip">{PERMISSION_CATALOG.find((c) => c.key === p)?.label || p}</span>)}
                  </div>
                </div>
              )}

              {/* Actions */}
              <div>
                <p className="mb-2 text-xs font-bold uppercase tracking-[0.12em] text-muted">Account actions</p>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  <button className="btn btn-secondary btn-sm" onClick={startEdit}><ShieldCheck className="h-3.5 w-3.5" /> Edit user</button>
                  {(u.status === "pending_verification" || u.status === "verified") && (
                    <button className="btn btn-secondary btn-sm" onClick={() => runQuick("resend_verification")}><Mail className="h-3.5 w-3.5" /> Resend code</button>
                  )}
                  {(u.status === "verified" || u.status === "invited") && (
                    <button className="btn btn-secondary btn-sm" onClick={() => runQuick("resend_invitation")}><Mail className="h-3.5 w-3.5" /> Resend activation link</button>
                  )}
                  <button className="btn btn-secondary btn-sm" onClick={() => runQuick("send_password_reset")}><KeyRound className="h-3.5 w-3.5" /> Reset password</button>
                  <button className="btn btn-secondary btn-sm" onClick={() => runQuick("revoke_sessions")}><LogOut className="h-3.5 w-3.5" /> Revoke sessions</button>
                  {u.status === "deactivated" ? (
                    <>
                      <button className="btn btn-secondary btn-sm" onClick={() => requestAction("restore", u)}><RotateCcw className="h-3.5 w-3.5" /> Restore</button>
                      <button className="btn btn-secondary btn-sm text-[#DC4545]" onClick={() => requestAction("permanent_delete", u)}><Trash2 className="h-3.5 w-3.5" /> Delete forever</button>
                    </>
                  ) : (
                    <>
                      {u.status === "active" ? (
                        <button className="btn btn-secondary btn-sm" onClick={() => requestAction("suspend", u)}><Ban className="h-3.5 w-3.5" /> Suspend</button>
                      ) : (
                        <button className="btn btn-secondary btn-sm" onClick={() => requestAction("reactivate", u)}><UserCheck className="h-3.5 w-3.5" /> Reactivate</button>
                      )}
                      <button className="btn btn-secondary btn-sm text-[#DC4545]" onClick={() => requestAction("delete", u)}><Trash2 className="h-3.5 w-3.5" /> Remove</button>
                    </>
                  )}
                </div>
              </div>

              {/* Attendance summary */}
              <div className="rounded-2xl border border-border p-4">
                <p className="flex items-center gap-2 font-display text-sm font-bold text-primary"><History className="h-4 w-4 text-royal" /> Attendance summary</p>
                <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl bg-light-blue/60 p-2.5"><p className="font-display text-lg font-extrabold text-primary">{data.attendanceSummary?.rate ?? 0}%</p><p className="text-[10.5px] font-semibold uppercase tracking-wide text-muted">Rate</p></div>
                  <div className="rounded-xl bg-[#16A36A]/10 p-2.5"><p className="font-display text-lg font-extrabold text-[#16A36A]">{(data.attendanceSummary?.present || 0) + (data.attendanceSummary?.late || 0)}</p><p className="text-[10.5px] font-semibold uppercase tracking-wide text-muted">Attended</p></div>
                  <div className="rounded-xl bg-[#DC4545]/8 p-2.5"><p className="font-display text-lg font-extrabold text-[#DC4545]">{data.attendanceSummary?.absent || 0}</p><p className="text-[10.5px] font-semibold uppercase tracking-wide text-muted">Absent</p></div>
                </div>
                {(data.recentAttendance || []).length > 0 && (
                  <div className="mt-3 space-y-1.5">
                    {data.recentAttendance.slice(0, 5).map((a: any) => (
                      <div key={a._id} className="flex items-center justify-between rounded-lg bg-bg/50 px-2.5 py-1.5 text-xs">
                        <span className="text-muted">{fmtDate(a.date)}</span>
                        <span className="flex items-center gap-2"><span className="text-muted">{a.checkInAt ? fmtDateTime(a.checkInAt) : "—"}</span><Badge status={a.status}>{statusLabel(a.status)}</Badge></span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Sessions */}
              <div className="rounded-2xl border border-border p-4">
                <p className="flex items-center gap-2 font-display text-sm font-bold text-primary"><Clock className="h-4 w-4 text-royal" /> Active sessions <span className="chip">{data.sessions?.length || 0}</span></p>
                {(data.sessions || []).length === 0 ? <p className="mt-2 text-xs text-muted">No active sessions.</p> : (
                  <div className="mt-2 space-y-1.5">
                    {data.sessions.map((x: any) => (
                      <div key={x.id} className="rounded-xl bg-bg/50 px-3 py-2 text-xs">
                        <p className="font-semibold text-primary">IP {x.ip}</p>
                        <p className="truncate text-muted">{x.userAgent}</p>
                        <p className="mt-0.5 text-[10.5px] text-muted">Started {fmtDateTime(x.createdAt)} · Expires {fmtDate(x.expiresAt)}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Audit history */}
              <div className="rounded-2xl border border-border p-4">
                <p className="flex items-center gap-2 font-display text-sm font-bold text-primary"><History className="h-4 w-4 text-royal" /> Recent audit history</p>
                {(data.auditHistory || []).length === 0 ? <p className="mt-2 text-xs text-muted">No audit events for this user yet.</p> : (
                  <div className="mt-2 space-y-1.5">
                    {data.auditHistory.map((a: any) => (
                      <div key={a._id} className="flex items-start justify-between gap-2 rounded-xl bg-bg/50 px-3 py-2 text-xs">
                        <span className="font-semibold text-primary">{a.action}</span>
                        <span className="shrink-0 text-[10.5px] text-muted">{fmtDateTime(a.createdAt)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex justify-end">
                <Link href="/hr/audit" className="text-xs font-semibold text-royal hover:underline">Open full audit log →</Link>
              </div>
            </>
          )}
        </div>
      ) : null}
    </Drawer>
  );
}
