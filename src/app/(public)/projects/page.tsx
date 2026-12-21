"use client";
import { useEffect, useState } from "react";
import { FolderKanban, ExternalLink } from "@/components/icons";

export default function Projects() {
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    fetch("/api/public/projects").then((r) => r.json()).then((j) => setItems(j.data?.items || [])).catch(() => {}).finally(() => setLoading(false));
  }, []);
  return (
    <div>
      <section className="hero-glow border-b border-border/60">
        <div className="container-page py-14 md:py-20">
          <p className="text-sm font-semibold uppercase tracking-wider text-royal">Showcase</p>
          <h1 className="mt-2 text-4xl font-extrabold tracking-tight text-primary">Student Projects</h1>
          <p className="mt-3 max-w-xl text-muted">Projects built by learners during their bootcamps.</p>
        </div>
      </section>
      <section className="container-page py-12">
        {loading ? <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{[1, 2, 3].map((i) => <div key={i} className="skeleton h-40" />)}</div> : items.length === 0 ? (
          <div className="card p-12 text-center"><FolderKanban className="mx-auto h-8 w-8 text-royal" /><p className="mt-3 font-semibold text-primary">No projects published yet.</p><p className="mt-1 text-sm text-muted">Approved student projects will be shown here.</p></div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((p) => (
              <div key={p._id} className="card card-hover flex flex-col p-6">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-light-blue text-royal"><FolderKanban className="h-5 w-5" /></span>
                <h3 className="mt-4 font-bold text-primary">{p.title}</h3>
                <p className="mt-2 flex-1 text-sm leading-relaxed text-muted">{p.description}</p>
                {p.repoUrl && <a href={p.repoUrl} target="_blank" rel="noreferrer" className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-royal">View project <ExternalLink className="h-3.5 w-3.5" /></a>}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
