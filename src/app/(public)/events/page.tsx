"use client";
import { useEffect, useState } from "react";
import { CalendarDays, MapPin } from "@/components/icons";

export default function Events() {
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    fetch("/api/public/events").then((r) => r.json()).then((j) => setItems(j.data?.items || [])).catch(() => {}).finally(() => setLoading(false));
  }, []);
  return (
    <div>
      <section className="hero-glow border-b border-border/60">
        <div className="container-page py-14 md:py-20">
          <p className="text-sm font-semibold uppercase tracking-wider text-royal">What&apos;s happening</p>
          <h1 className="mt-2 text-4xl font-extrabold tracking-tight text-primary">Events</h1>
          <p className="mt-3 max-w-xl text-muted">Workshops, sessions and community events.</p>
        </div>
      </section>
      <section className="container-page py-12">
        {loading ? <div className="grid gap-5 md:grid-cols-2">{[1, 2].map((i) => <div key={i} className="skeleton h-36" />)}</div> : items.length === 0 ? (
          <div className="card p-12 text-center"><CalendarDays className="mx-auto h-8 w-8 text-royal" /><p className="mt-3 font-semibold text-primary">No upcoming events.</p><p className="mt-1 text-sm text-muted">Check back soon for new events.</p></div>
        ) : (
          <div className="grid gap-5 md:grid-cols-2">
            {items.map((e) => (
              <div key={e._id} className="card card-hover p-6">
                <div className="flex items-start gap-4">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-light-blue text-royal"><CalendarDays className="h-5 w-5" /></span>
                  <div>
                    <h3 className="font-bold text-primary">{e.title}</h3>
                    <p className="mt-1 text-sm leading-relaxed text-muted">{e.description}</p>
                    <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
                      <span className="flex items-center gap-1"><CalendarDays className="h-3.5 w-3.5" /> {new Date(e.startsAt).toLocaleString()}</span>
                      {e.location && <span className="flex items-center gap-1"><MapPin className="h-3.5 w-3.5" /> {e.location}</span>}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
