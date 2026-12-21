"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Users, Sparkles, GraduationCap, BookOpen } from "@/components/icons";
import { Reveal, StaggerGroup, StaggerItem } from "@/components/motion/Reveal";

export default function Mentors() {
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/mentors").then((r) => r.json()).then((j) => setItems(j.data?.items || [])).catch(() => {}).finally(() => setLoading(false));
  }, []);

  return (
    <div>
      <section className="hero-glow relative overflow-hidden border-b border-border/70">
        <div className="pointer-events-none absolute inset-0 bg-grid opacity-50" aria-hidden="true" />
        <div className="container-page relative py-14 text-center md:py-20">
          <Reveal>
            <p className="eyebrow-pill justify-center"><Sparkles className="h-3.5 w-3.5" /> Our Team</p>
            <h1 className="mx-auto mt-3 max-w-3xl font-display text-4xl font-extrabold leading-tight tracking-[-0.03em] text-primary sm:text-5xl">Mentors who guide the journey</h1>
            <p className="mx-auto mt-4 max-w-2xl text-[15.5px] leading-relaxed text-muted">Meet the mentors who teach, review and support learners through each bootcamp. Profiles are managed by the HR team.</p>
          </Reveal>
        </div>
      </section>

      <section className="container-page py-12 md:py-16">
        {loading ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{[1, 2, 3].map((i) => <div key={i} className="skeleton h-64" />)}</div>
        ) : items.length === 0 ? (
          <Reveal className="card p-12 text-center">
            <span className="icon-tile mx-auto"><Users className="h-5 w-5" /></span>
            <p className="mt-4 font-display text-lg font-bold text-primary">Mentor profiles will appear here.</p>
            <p className="mt-1.5 text-sm text-muted">Profiles are added by the HR team.</p>
            <Link href="/apply" className="btn btn-primary mt-5">Apply Now</Link>
          </Reveal>
        ) : (
          <StaggerGroup className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3" stagger={0.08}>
            {items.map((m) => (
              <StaggerItem key={m._id} className="h-full">
                <Link href={`/mentors/${m._id}`} className="card card-hover group flex h-full flex-col overflow-hidden">
                  <div className="relative h-28 overflow-hidden bg-gradient-to-br from-[#075B49] via-[#08745B] to-[#4a90cf]">
                    <div className="absolute inset-0 bg-grid opacity-20" aria-hidden="true" />
                    <div className="absolute -right-6 -top-8 h-28 w-28 rounded-full bg-white/10" aria-hidden="true" />
                    <span className="absolute bottom-3 right-4 inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-1 text-[10.5px] font-semibold text-white backdrop-blur"><GraduationCap className="h-3.5 w-3.5" /> Mentor</span>
                  </div>
                  <div className="relative flex flex-1 flex-col px-6 pb-6 pt-0">
                    <div className="-mt-9">
                      {m.profile?.avatarUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={m.profile.avatarUrl} alt="" className="h-[4.5rem] w-[4.5rem] rounded-2xl object-cover shadow-lg ring-4 ring-card transition-transform duration-300 group-hover:scale-[1.04]" />
                      ) : (
                        <span className="flex h-[4.5rem] w-[4.5rem] items-center justify-center rounded-2xl bg-gradient-to-br from-[#F5C45E] to-[#F5C45E] font-display text-xl font-extrabold text-[#075B49] shadow-lg ring-4 ring-card transition-transform duration-300 group-hover:scale-[1.04]">
                          {m.name?.split(" ").map((w: string) => w[0]).slice(0, 2).join("").toUpperCase()}
                        </span>
                      )}
                    </div>
                    <h2 className="mt-4 font-display text-[17px] font-bold text-primary transition-colors group-hover:text-royal-dark dark:group-hover:text-royal">{m.name}</h2>
                    <p className="mt-0.5 text-sm text-muted">{m.profile?.designation || "Mentor"}{m.profile?.department ? ` · ${m.profile.department}` : ""}</p>
                    <p className="mt-3 line-clamp-3 flex-1 text-sm leading-relaxed text-muted">{m.profile?.bio || "Mentor profile details are shared by the HR team."}</p>
                    <div className="mt-4 flex flex-wrap gap-1.5">
                      {(m.bootcamps?.length ? m.bootcamps.slice(0, 3) : ["Mentorship"]).map((tag: string) => (
                        <span key={tag} className="chip"><BookOpen className="h-3 w-3" /> {tag}</span>
                      ))}
                    </div>
                    <span className="mt-5 inline-flex items-center gap-1.5 border-t border-border pt-4 text-sm font-semibold text-royal-dark dark:text-royal">
                      View profile <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                    </span>
                  </div>
                </Link>
              </StaggerItem>
            ))}
          </StaggerGroup>
        )}
      </section>
    </div>
  );
}
