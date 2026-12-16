"use client";
import { useResource } from "@/lib/useResource";
import { Card } from "@/components/ui/Card";
import { Spinner, EmptyState } from "@/components/ui/Spinner";
import Link from "next/link";
export default function StudentCertificates() {
  const { items, loading } = useResource<any>("/api/certificates");
  return (<div className="space-y-6"><h2 className="text-2xl font-bold text-primary">Certificates</h2><Card>{loading ? <Spinner /> : items.length === 0 ? <EmptyState title="No certificates" /> : (<ul className="space-y-2">{items.map((c) => (<li key={c._id} className="text-primary">{c.title} — {c.certificateId} <Link href={`/verify?${c.certificateId}`} className="text-royal text-xs ml-2">Verify</Link></li>))}</ul>)}</Card></div>);
}