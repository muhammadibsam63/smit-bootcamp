"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { BookOpen, Clock, ArrowRight, Search, Code, Smartphone, BarChart3, Palette, CheckCircle2, Layers, Sparkles } from "@/components/icons";
import { Reveal, StaggerGroup, StaggerItem } from "@/components/motion/Reveal";

const cardGradients = [
  "from-[#075B49] via-[#075B49] to-[#08745B]",
  "from-[#075B49] via-[#08745B] to-[#0879D5]",
  "from-[#075B49] via-[#075B49] to-[#F5C45E]",
];

function bootcampIcon(name: string) {
  const n = (name || "").toLowerCase();
  if (n.includes("mobile") || n.includes("android") || n.includes("ios")) return Smartphone;
  if (n.includes("data") || n.includes("ai") || n.includes("science") || n.includes("machine")) return BarChart3;
  if (n.includes("design") || n.includes("graphic") || n.includes("ui")) return Palette;
  if (n.includes("web") || n.includes("full") || n.includes("stack") || n.includes("code")) return Code;
  return BookOpen;
}

export default function Bootcamps() {
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");

  useEffect(() => {
    fetch("/api/bootcamps?status=published").then((r) => r.json()).then((j) => setItems(j.data?.items || [])).catch(() => {}).finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (!term) return items;
    return items.filter((b) => [b.name, b.description, ...(b.topics || []), ...(b.technologies || [])].filter(Boolean).join(" ").toLowerCase().includes(term));
  }, [items, q]);

  return (
    <div>
      <section className="hero-glow relative overflow-hidden border-b border-border/70">
        <div className="pointer-events-none absolute inset-0 bg-grid opacity-50" aria-hidden="true" />
        <div className="container-page relative py-14 md:py-20">
          <Reveal className="max-w-2xl">
            <p className="eyebrow-pill"><BookOpen className="h-3.5 w-3.5" /> Programs</p>
            <h1 className="mt-3 font-display text-4xl font-extrabold tracking-[-0.03em] text-primary sm:text-5xl">Bootcamps</h1>
            <p className="mt-4 text-[15.5px] leading-relaxed text-muted">Choose a program and start your journey. Each bootcamp is taught in batches with daily classes, practical assignments and mentor feedback.</p>
          </Reveal>
          <Reveal delay={0.1} className="mt-7 max-w-md">
            <div className="relative">
              <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <input className="input h-12 rounded-2xl pl-11 shadow-sm" placeholder="Search by name, topic or technology…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search bootcamps" />
            </div>
            {!loading && items.length > 0 && <p className="mt-2.5 text-xs text-muted">Showing {filtered.length} of {items.length} published bootcamp{items.length === 1 ? "" : "s"}</p>}
          </Reveal>
        </div>
      </section>

      <section className="container-page py-12 md:py-16">
        {loading ? (
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">{[1, 2, 3, 4, 5, 6].map((i) => <div key={i} className="skeleton h-80" />)}</div>
        ) : filtered.length === 0 ? (
          <Reveal className="card p-12 text-center">
            <span className="icon-tile mx-auto"><BookOpen className="h-5 w-5" /></span>
            <p className="mt-4 font-display text-lg font-bold text-primary">{items.length === 0 ? "No bootcamps published yet." : "No bootcamps match your search."}</p>
            <p className="mt-1.5 text-sm text-muted">{items.length === 0 ? "Check back soon or submit an application and our team will guide you." : "Try a different keyword, or clear the search."}</p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              {items.length > 0 && <button onClick={() => setQ("")} className="btn btn-secondary">Clear search</button>}
              <Link href="/apply" className="btn btn-primary">Apply Now</Link>
            </div>
          </Reveal>
        ) : (
          <StaggerGroup className="grid gap-5 md:grid-cols-2 lg:grid-cols-3" stagger={0.07}>
            {filtered.map((b, i) => {
              const Icon = bootcampIcon(b.name);
              const topics: string[] = Array.isArray(b.topics) ? b.topics : [];
              const tech: string[] = Array.isArray(b.technologies) ? b.technologies : [];
              return (
                <StaggerItem key={b._id} className="h-full">
                  <div className="card card-hover group flex h-full flex-col overflow-hidden">
                    <div className={`relative h-36 overflow-hidden bg-gradient-to-br ${cardGradients[i % cardGradients.length]} p-5`}>
                      <div className="absolute inset-0 bg-grid opacity-25" aria-hidden="true" />
                      <div className="absolute -right-8 -top-10 h-36 w-36 rounded-full bg-white/10" aria-hidden="true" />
                      <div className="absolute -bottom-14 -left-8 h-32 w-32 rounded-full bg-white/10" aria-hidden="true" />
                      <svg className="absolute right-5 top-4 h-16 w-16 text-white/20" viewBox="0 0 100 100" fill="none" aria-hidden="true">
                        <circle cx="50" cy="50" r="44" stroke="currentColor" strokeWidth="2" strokeDasharray="5 7" />
                      </svg>
                      <Icon className="absolute -bottom-3 right-3 h-24 w-24 text-white/10" aria-hidden="true" />
                      <div className="relative flex h-full flex-col justify-between text-white">
                        <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.14em] backdrop-blur"><Sparkles className="h-3 w-3" /> Bootcamp</span>
                        <div className="flex items-center gap-3">
                          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/20 shadow-inner backdrop-blur transition-transform duration-300 group-hover:scale-110"><Icon className="h-5 w-5" /></span>
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-semibold backdrop-blur"><Clock className="h-3.5 w-3.5" /> {b.durationWeeks ? `${b.durationWeeks} weeks` : "Flexible duration"}</span>
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-1 flex-col p-6">
                      <div className="flex items-start justify-between gap-3">
                        <h2 className="font-display text-lg font-extrabold leading-snug text-primary transition-colors group-hover:text-royal-dark dark:group-hover:text-royal">{b.name}</h2>
                      </div>
                      <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-muted">{b.description || "Program details are shared during admissions."}</p>

                      {topics.length > 0 && (
                        <ul className="mt-4 space-y-1.5">
                          {topics.slice(0, 3).map((t) => (
                            <li key={t} className="flex items-start gap-2 text-[13px] text-muted"><CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success" /> {t}</li>
                          ))}
                        </ul>
                      )}

                      {tech.length > 0 && (
                        <div className="mt-4 flex flex-wrap gap-1.5">
                          {tech.slice(0, 4).map((t) => <span key={t} className="chip">{t}</span>)}
                          {tech.length > 4 && <span className="chip">+{tech.length - 4}</span>}
                        </div>
                      )}

                      <div className="mt-5 flex items-center gap-2 border-t border-border pt-4">
                        <span className="mr-auto inline-flex items-center gap-1.5 text-xs font-semibold text-success"><span className="h-1.5 w-1.5 rounded-full bg-success" /> Applications open</span>
                      </div>
                      <div className="mt-3 flex items-center gap-2">
                        <Link href={`/apply?bootcamp=${b._id}`} className="btn btn-primary btn-sm flex-1">Apply Now</Link>
                        <Link href={`/bootcamps/${b._id}`} className="btn btn-secondary btn-sm flex-1">View Details <ArrowRight className="h-3.5 w-3.5" /></Link>
                      </div>
                    </div>
                  </div>
                </StaggerItem>
              );
            })}
          </StaggerGroup>
        )}
      </section>

      <section className="container-page pb-4">
        <Reveal>
          <div className="card flex flex-col items-center justify-between gap-4 p-7 sm:flex-row">
            <div className="flex items-center gap-4">
              <span className="icon-tile h-12 w-12"><Layers className="h-5 w-5" /></span>
              <div>
                <p className="font-display font-bold text-primary">Not sure which program fits you?</p>
                <p className="mt-1 text-sm text-muted">Submit an application and choose “Not sure yet”. Our team will help you decide.</p>
              </div>
            </div>
            <Link href="/apply" className="btn btn-primary shrink-0">Apply Now <ArrowRight className="h-4 w-4" /></Link>
          </div>
        </Reveal>
      </section>
    </div>
  );
}
