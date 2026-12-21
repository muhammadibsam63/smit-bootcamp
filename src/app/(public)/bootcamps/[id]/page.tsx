"use client";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { BookOpen, Clock, ArrowLeft, CheckCircle2, ArrowRight, Sparkles, Layers, GraduationCap, Code, Smartphone, BarChart3, Palette } from "@/components/icons";
import { Reveal, StaggerGroup, StaggerItem } from "@/components/motion/Reveal";

function bootcampIconEl(name: string, className: string) {
  const n = (name || "").toLowerCase();
  if (n.includes("mobile") || n.includes("android") || n.includes("ios")) return <Smartphone className={className} />;
  if (n.includes("data") || n.includes("ai") || n.includes("science") || n.includes("machine")) return <BarChart3 className={className} />;
  if (n.includes("design") || n.includes("graphic") || n.includes("ui")) return <Palette className={className} />;
  if (n.includes("web") || n.includes("full") || n.includes("stack") || n.includes("code")) return <Code className={className} />;
  return <BookOpen className={className} />;
}

const steps = [
  { title: "Submit your application", desc: "Fill in the online form and choose this bootcamp." },
  { title: "Application review", desc: "The admissions team reviews your details and contacts you with next steps." },
  { title: "Enrollment", desc: "Accepted applicants receive batch and portal details from the team." },
];

export default function BootcampDetail() {
  const params = useParams<{ id: string }>();
  const [item, setItem] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    fetch(`/api/bootcamps/${params.id}`)
      .then(async (r) => { const j = await r.json(); if (!r.ok) throw new Error(j.error || "Not found"); return j.data; })
      .then((d) => setItem(d))
      .catch(() => setNotFound(true))
      .finally(() => setLoading(false));
  }, [params.id]);

  if (loading) return <div className="container-page py-16"><div className="skeleton h-72" /></div>;
  if (notFound || !item) return (
    <div className="container-page py-24 text-center">
      <span className="icon-tile mx-auto"><BookOpen className="h-5 w-5" /></span>
      <h1 className="mt-4 font-display text-2xl font-extrabold text-primary">Bootcamp not found</h1>
      <p className="mt-2 text-sm text-muted">This program may have been moved or is not published.</p>
      <Link href="/bootcamps" className="btn btn-secondary mt-6"><ArrowLeft className="h-4 w-4" /> Back to bootcamps</Link>
    </div>
  );

  const topics: string[] = Array.isArray(item.topics) ? item.topics : [];
  const tech: string[] = Array.isArray(item.technologies) ? item.technologies : [];
  const isPublished = item.status === "published";

  return (
    <div>
      <section className="relative overflow-hidden bg-gradient-to-br from-[#075B49] via-[#08745B] to-[#08745B] text-white">
        <div className="pointer-events-none absolute inset-0 bg-grid opacity-15" aria-hidden="true" />
        <div className="pointer-events-none absolute -right-16 -top-16 h-72 w-72 rounded-full bg-[#F5C45E]/30 blur-3xl animate-blob" aria-hidden="true" />
        <div className="container-page relative py-10 md:py-16">
          <Link href="/bootcamps" className="inline-flex items-center gap-1.5 text-sm text-white/80 transition hover:text-white"><ArrowLeft className="h-4 w-4" /> All bootcamps</Link>
          <div className="mt-7 grid gap-10 lg:grid-cols-[1.35fr_0.65fr] lg:items-end">
            <Reveal>
              <div className="flex items-center gap-3">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15 backdrop-blur">{bootcampIconEl(item.name, "h-6 w-6")}</span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold backdrop-blur"><Sparkles className="h-3.5 w-3.5" /> Bootcamp</span>
              </div>
              <h1 className="mt-5 font-display text-3xl font-extrabold leading-tight tracking-[-0.03em] sm:text-5xl">{item.name}</h1>
              <p className="mt-4 max-w-2xl text-[15.5px] leading-relaxed text-white/80">{item.description || "Program details are shared during admissions."}</p>
              <div className="mt-6 flex flex-wrap gap-2.5 text-sm">
                <span className="inline-flex items-center gap-2 rounded-xl bg-white/12 px-3.5 py-2 font-semibold backdrop-blur"><Clock className="h-4 w-4" /> {item.durationWeeks ? `${item.durationWeeks} weeks` : "Flexible duration"}</span>
                <span className="inline-flex items-center gap-2 rounded-xl bg-white/12 px-3.5 py-2 font-semibold backdrop-blur"><CheckCircle2 className="h-4 w-4" /> {isPublished ? "Applications open" : "Not open yet"}</span>
              </div>
            </Reveal>
            <Reveal delay={0.12}>
              <div className="rounded-2xl border border-white/20 bg-white/10 p-5 backdrop-blur">
                <p className="text-sm font-bold">Interested in this program?</p>
                <p className="mt-1 text-xs leading-relaxed text-white/75">Submit an application online. The admissions team will contact you with the next steps.</p>
                {isPublished ? (
                  <Link href={`/apply?bootcamp=${item._id}`} className="btn btn-white mt-4 w-full">Apply Now <ArrowRight className="h-4 w-4" /></Link>
                ) : (
                  <Link href="/bootcamps" className="btn btn-outline-light mt-4 w-full">See open bootcamps</Link>
                )}
              </div>
            </Reveal>
          </div>
        </div>
      </section>

      <section className="container-page grid gap-8 py-12 md:py-16 lg:grid-cols-[1.4fr_0.6fr]">
        <div className="space-y-6">
          <Reveal>
            <div className="card p-6 sm:p-8">
              <h2 className="font-display text-xl font-extrabold text-primary">About this bootcamp</h2>
              <p className="mt-3 text-[15px] leading-relaxed text-muted">{item.description || "Program details are shared by the admissions team."}</p>
              {topics.length > 0 && (
                <>
                  <h3 className="mt-7 font-display text-base font-bold text-primary">What you will learn</h3>
                  <StaggerGroup className="mt-4 grid gap-2.5 sm:grid-cols-2">
                    {topics.map((t) => (
                      <StaggerItem key={t}>
                        <div className="flex items-start gap-2.5 rounded-xl border border-border bg-bg/60 px-3.5 py-3 text-sm text-primary">
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" /> {t}
                        </div>
                      </StaggerItem>
                    ))}
                  </StaggerGroup>
                </>
              )}
              {tech.length > 0 && (
                <>
                  <h3 className="mt-7 font-display text-base font-bold text-primary">Technologies &amp; tools</h3>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {tech.map((t) => <span key={t} className="chip text-[13px]">{t}</span>)}
                  </div>
                </>
              )}
            </div>
          </Reveal>

          <Reveal>
            <div className="card p-6 sm:p-8">
              <h2 className="font-display text-xl font-extrabold text-primary">How to apply</h2>
              <div className="mt-5 space-y-4">
                {steps.map((s, i) => (
                  <div key={s.title} className="flex gap-4">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-light-blue font-display text-sm font-extrabold text-royal-dark dark:text-royal">{i + 1}</span>
                    <div>
                      <p className="font-semibold text-primary">{s.title}</p>
                      <p className="mt-0.5 text-sm leading-relaxed text-muted">{s.desc}</p>
                    </div>
                  </div>
                ))}
              </div>
              {isPublished && (
                <Link href={`/apply?bootcamp=${item._id}`} className="btn btn-primary mt-6">Apply Now <ArrowRight className="h-4 w-4" /></Link>
              )}
            </div>
          </Reveal>
        </div>

        <div className="space-y-5">
          <Reveal delay={0.08}>
            <div className="card p-6">
              <h2 className="font-display text-base font-bold text-primary">Program facts</h2>
              <dl className="mt-4 space-y-4 text-sm">
                <div className="flex items-start gap-3">
                  <span className="icon-tile h-9 w-9 rounded-xl"><Clock className="h-4 w-4" /></span>
                  <div><dt className="text-xs text-muted">Duration</dt><dd className="font-semibold text-primary">{item.durationWeeks ? `${item.durationWeeks} weeks` : "Shared during admissions"}</dd></div>
                </div>
                <div className="flex items-start gap-3">
                  <span className="icon-tile h-9 w-9 rounded-xl"><GraduationCap className="h-4 w-4" /></span>
                  <div><dt className="text-xs text-muted">Eligibility</dt><dd className="font-semibold leading-relaxed text-primary">{item.eligibility || "Shared during admissions"}</dd></div>
                </div>
                <div className="flex items-start gap-3">
                  <span className="icon-tile h-9 w-9 rounded-xl"><Layers className="h-4 w-4" /></span>
                  <div><dt className="text-xs text-muted">Application status</dt><dd className={`font-semibold ${isPublished ? "text-success" : "text-muted"}`}>{isPublished ? "Open for applications" : "Not open yet"}</dd></div>
                </div>
              </dl>
            </div>
          </Reveal>
          <Reveal delay={0.14}>
            <div className="card bg-light-blue/50 p-6">
              <h2 className="font-display text-base font-bold text-primary">Already applied?</h2>
              <p className="mt-2 text-sm leading-relaxed text-muted">Use the reference number you received to follow up with the admissions team through the contact page.</p>
              <Link href="/contact" className="btn btn-secondary btn-sm mt-4">Contact admissions</Link>
            </div>
          </Reveal>
        </div>
      </section>
    </div>
  );
}
