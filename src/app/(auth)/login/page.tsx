"use client";
import { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowLeft, ArrowRight, Briefcase, GraduationCap, ShieldCheck } from "@/components/icons";
import { LogoMark } from "@/components/Logo";

function PortalSelectionInner() {
  const reduce = useReducedMotion();
  const next = useSearchParams().get("next");
  const q = next ? `?next=${encodeURIComponent(next)}` : "";
  const cards = [
    {
      href: `/login/student${q}`,
      icon: GraduationCap,
      heading: "Student Portal",
      description: "Access your learning journey, attendance, projects and certificates.",
      cta: "Continue as Student",
      roles: null as string | null,
    },
    {
      href: `/login/staff${q}`,
      icon: Briefcase,
      heading: "Staff Portal",
      description: "A secure workspace for HR, mentors and staff operations.",
      cta: "Continue to Staff Portal",
      roles: "HR · Mentor · Staff",
    },
  ];
  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-bg">
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        <div className="absolute -left-24 top-1/4 h-80 w-80 rounded-full bg-[#0B896B]/10 blur-3xl" />
        <div className="absolute -right-16 bottom-1/4 h-80 w-80 rounded-full bg-[#F5C45E]/12 blur-3xl" />
        <div className="absolute inset-0 bg-dots opacity-30" />
      </div>
      <header className="relative mx-auto flex w-full max-w-5xl items-center justify-between px-5 py-6">
        <Link href="/" className="flex items-center gap-3" aria-label="SMIT BOOTCAMP home">
          <LogoMark className="h-10 w-10" />
          <span className="leading-tight">
            <span className="block font-display text-[16px] font-extrabold tracking-tight text-primary">SMIT BOOTCAMP</span>
            <span className="block text-[10px] font-semibold uppercase tracking-[0.22em] text-muted">Learn · Build · Innovate</span>
          </span>
        </Link>
        <Link href="/" className="inline-flex items-center gap-1.5 text-sm text-muted transition hover:text-royal-dark">
          <ArrowLeft className="h-4 w-4" /> Back to website
        </Link>
      </header>

      <main className="relative mx-auto flex w-full max-w-5xl flex-1 flex-col items-center justify-center px-5 pb-16">
        <p className="eyebrow-pill"><ShieldCheck className="h-3.5 w-3.5" /> Secure Portals</p>
        <h1 className="mt-5 text-center font-display text-4xl font-extrabold tracking-tight text-primary sm:text-5xl">
          Welcome to <span className="text-[#0B896B]">SMIT BOOTCAMP</span>
        </h1>
        <p className="mt-3 max-w-xl text-center text-[15px] leading-relaxed text-muted">
          Choose your portal to sign in. Your role is verified securely on the server.
        </p>

        <div className="mt-10 grid w-full max-w-3xl gap-5 sm:grid-cols-2">
          {cards.map((c, i) => (
            <motion.div key={c.heading}
              initial={reduce ? false : { opacity: 0, y: 22 }} animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: i * 0.12 }}>
              <Link href={c.href}
                className="card card-hover group flex h-full flex-col p-7 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#0B896B]"
                aria-label={c.cta}>
                <span className="icon-tile !h-14 !w-14 !rounded-2xl bg-[#E7F4ED] text-[#08745B]">
                  <c.icon className="h-6 w-6" />
                </span>
                <h2 className="mt-5 font-display text-2xl font-extrabold tracking-tight text-primary">{c.heading}</h2>
                {c.roles && <p className="mt-1 text-xs font-bold uppercase tracking-[0.14em] text-[#0B896B]">{c.roles}</p>}
                <p className="mt-2 flex-1 text-sm leading-relaxed text-muted">{c.description}</p>
                <span className="btn btn-primary mt-6 w-full">
                  {c.cta} <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                </span>
              </Link>
            </motion.div>
          ))}
        </div>

        <p className="mt-8 text-center text-sm text-muted">
          New here? <Link href="/apply" className="font-semibold text-royal-dark hover:underline">Apply for a bootcamp</Link>
          <span className="mx-2 text-border">|</span>
          <Link href="/verify" className="font-semibold text-royal-dark hover:underline">Verify a certificate</Link>
        </p>
      </main>
    </div>
  );
}

export default function PortalSelectionPage() {
  return (
    <Suspense fallback={null}>
      <PortalSelectionInner />
    </Suspense>
  );
}
