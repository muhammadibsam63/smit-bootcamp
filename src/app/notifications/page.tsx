"use client";
import Link from "next/link";
import { ArrowLeft, Bell } from "@/components/icons";
import { useResource } from "@/lib/useResource";
import { Card } from "@/components/ui/Card";
import { Spinner, EmptyState } from "@/components/ui/Spinner";

export default function NotificationsPage() {
  const { items, loading } = useResource<any>("/api/notifications");
  return (
    <div className="min-h-screen bg-bg">
      <div className="mx-auto w-full max-w-3xl px-4 py-8 md:py-12">
        <Link href="/" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-royal"><ArrowLeft className="h-4 w-4" /> Back</Link>
        <div className="mt-4 flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-royal to-accent text-white"><Bell className="h-5 w-5" /></span>
          <div><h1 className="page-title">Notifications</h1><p className="page-subtitle">Updates and alerts for your account.</p></div>
        </div>
        <Card className="mt-6">
          {loading ? <Spinner /> : items.length === 0 ? <EmptyState title="No notifications" description="You are all caught up." /> : (
            <div className="divide-y divide-border">
              {items.map((n) => (
                <div key={n._id} className="flex gap-3 py-4 first:pt-0 last:pb-0">
                  <span className={`mt-1 h-2 w-2 shrink-0 rounded-full ${n.read ? "bg-border" : "bg-royal"}`} />
                  <div><p className="font-semibold text-primary">{n.title}</p><p className="mt-0.5 text-sm text-muted">{n.body}</p></div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
