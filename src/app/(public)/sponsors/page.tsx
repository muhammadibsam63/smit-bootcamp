"use client";
import { useEffect, useState } from "react";
import { Handshake } from "@/components/icons";

export default function Sponsors() {
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    fetch("/api/public/sponsors").then((r) => r.json()).then((j) => setItems(j.data?.items || [])).catch(() => {}).finally(() => setLoading(false));
  }, []);
  return (
    <div>
      <section className="hero-glow border-b border-border/60">
        <div className="container-page py-14 md:py-20">
          <p className="text-sm font-semibold uppercase tracking-wider text-royal">Partners</p>
          <h1 className="mt-2 text-4xl font-extrabold tracking-tight text-primary">Sponsors</h1>
          <p className="mt-3 max-w-xl text-muted">Organizations that support our learners and programs.</p>
        </div>
      </section>
      <section className="container-page py-12">
        {loading ? <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{[1, 2, 3].map((i) => <div key={i} className="skeleton h-32" />)}</div> : items.length === 0 ? (
          <div className="card p-12 text-center"><Handshake className="mx-auto h-8 w-8 text-royal" /><p className="mt-3 font-semibold text-primary">Sponsor list will be published here.</p></div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((s) => (
              <div key={s._id} className="card card-hover p-6">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-light-blue text-royal"><Handshake className="h-5 w-5" /></span>
                <h3 className="mt-4 font-bold text-primary">{s.name}</h3>
                {s.description && <p className="mt-2 text-sm leading-relaxed text-muted">{s.description}</p>}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
