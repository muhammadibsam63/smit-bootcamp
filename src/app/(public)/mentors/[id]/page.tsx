"use client";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, ArrowRight, BookOpen, GraduationCap, Layers, UserX } from "@/components/icons";
import { Reveal, StaggerGroup, StaggerItem } from "@/components/motion/Reveal";

export default function MentorProfile() {
  const params = useParams<{ id: string }>();
  const [mentor, setMentor] = useState<any>(null);
  const [batches, setBatches] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    fetch(`/api/mentors/${params.id}`)
      .then(async (r) => { const j = await r.json(); if (!r.ok) throw new Error(j.error || "Not found"); return j.data; })
      .then((d) => { setMentor(d.mentor); setBatches(d.batches || []); })
      .catch(() => setNotFound(true))
      .finally(() => setLoading(false));
  }, [params.id]);

  if (loading) return <div className="container-page py-16"><div className="skeleton h-72" /></div>;
  if (notFound || !mentor) return (
    <div className="container-page py-24 text-center">
      <span className="icon-tile mx-auto"><UserX className="h-5 w-5" /></span>
      <h1 className="mt-4 font-display text-2xl font-extrabold text-primary">Mentor not found</h1>
      <p className="mt-2 text-sm text-muted">This profile may have been moved or is not available.</p>
      <Link href="/mentors" className="btn btn-secondary mt-6"><ArrowLeft className="h-4 w-4" /> Back to mentors</Link>
    </div>
  );

  const initials = mentor.name?.split(" ").map((w: string) => w[0]).slice(0, 2).join("").toUpperCase();
  const bootcamps = Array.from(new Set(batches.map((b: any) => b.bootcampId?.name).filter(Boolean))) as string[];

  return (
    <div>
      <section className="hero-glow border-b border-border/70">
        <div className="container-page py-10 md:py-14">
          <Link href="/mentors" className="inline-flex items-center gap-1.5 text-sm text-muted transition hover:text-royal-dark dark:hover:text-royal"><ArrowLeft className="h-4 w-4" /> All mentors</Link>
          <div className="mt-6 grid gap-8 lg:grid-cols-[1.4fr_0.6fr] lg:items-center">
            <Reveal className="flex flex-col gap-6 sm:flex-row sm:items-center">
              {mentor.profile?.avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={mentor.profile.avatarUrl} alt="" className="h-28 w-28 shrink-0 rounded-[1.75rem] object-cover shadow-xl ring-4 ring-card" />
              ) : (
                <span className="flex h-28 w-28 shrink-0 items-center justify-center rounded-[1.75rem] bg-gradient-to-br from-[#F5C45E] to-[#F5C45E] font-display text-3xl font-extrabold text-[#075B49] shadow-xl ring-4 ring-card">{initials}</span>
              )}
              <div>
                <span className="chip"><GraduationCap className="h-3.5 w-3.5" /> Mentor</span>
                <h1 className="mt-3 font-display text-3xl font-extrabold tracking-tight text-primary sm:text-4xl">{mentor.name}</h1>
                <p className="mt-1.5 text-[15px] font-medium text-muted">{mentor.profile?.designation || "Mentor"}{mentor.profile?.department ? ` · ${mentor.profile.department}` : ""}</p>
                {mentor.profile?.bio && <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted">{mentor.profile.bio}</p>}
              </div>
            </Reveal>
            <Reveal delay={0.1}>
              <div className="card p-5">
                <p className="text-xs font-bold uppercase tracking-[0.16em] text-muted">Interested in learning here?</p>
                <p className="mt-2 text-sm leading-relaxed text-muted">Explore published bootcamps and submit an application online.</p>
                <div className="mt-4 flex flex-col gap-2">
                  <Link href="/bootcamps" className="btn btn-primary w-full">Explore Bootcamps</Link>
                  <Link href="/apply" className="btn btn-secondary w-full">Apply Now <ArrowRight className="h-4 w-4" /></Link>
                </div>
              </div>
            </Reveal>
          </div>
        </div>
      </section>

      <section className="container-page grid gap-8 py-12 lg:grid-cols-3">
        <Reveal className="lg:col-span-2">
          <h2 className="font-display text-xl font-extrabold text-primary">Assigned batches</h2>
          {batches.length === 0 ? (
            <div className="card mt-4 p-8 text-center text-sm text-muted">No batches are currently assigned to this mentor.</div>
          ) : (
            <StaggerGroup className="mt-4 space-y-3">
              {batches.map((b) => (
                <StaggerItem key={b._id}>
                  <div className="card card-hover flex flex-wrap items-center justify-between gap-3 p-5">
                    <div className="flex items-center gap-3.5">
                      <span className="icon-tile"><Layers className="h-5 w-5" /></span>
                      <div>
                        <p className="font-bold text-primary">{b.name}</p>
                        <p className="text-xs text-muted">{b.code}{b.bootcampId?.name ? ` · ${b.bootcampId.name}` : ""}</p>
                      </div>
                    </div>
                    <span className="chip capitalize">{b.status}</span>
                  </div>
                </StaggerItem>
              ))}
            </StaggerGroup>
          )}
        </Reveal>
        <Reveal delay={0.08}>
          <div className="card p-6">
            <h2 className="flex items-center gap-2 font-display text-base font-bold text-primary"><BookOpen className="h-4 w-4 text-royal" /> Bootcamps</h2>
            {bootcamps.length === 0 ? (
              <p className="mt-3 text-sm text-muted">No bootcamp tags yet.</p>
            ) : (
              <ul className="mt-3 space-y-2">
                {bootcamps.map((name) => <li key={name} className="rounded-xl bg-light-blue/60 px-3.5 py-2.5 text-sm font-medium text-primary">{name}</li>)}
              </ul>
            )}
          </div>
        </Reveal>
      </section>
    </div>
  );
}
