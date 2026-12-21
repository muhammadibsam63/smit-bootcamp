"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Menu, X, ArrowRight } from "@/components/icons";
import { useEffect, useState } from "react";

import { Wordmark } from "@/components/Logo";
import { InstallApp } from "@/components/InstallApp";

const links = [
  { href: "/", label: "Home" },
  { href: "/about", label: "About" },
  { href: "/bootcamps", label: "Bootcamps" },
  { href: "/mentors", label: "Mentors" },
  { href: "/projects", label: "Projects" },
  { href: "/events", label: "Events" },
  { href: "/contact", label: "Contact" },
];

export function PublicNav() {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const pathname = usePathname();
  const reduce = useReducedMotion();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => { setOpen(false); }, [pathname]);
  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [open]);

  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/"));

  return (
    <header className="sticky top-0 z-40 px-3 pt-3 sm:px-5 sm:pt-4">
      <div className={`glass mx-auto flex h-16 max-w-[1200px] items-center justify-between gap-3 rounded-2xl border px-4 transition-shadow duration-300 sm:px-6 ${scrolled ? "border-border shadow-[0_18px_40px_-24px_rgba(32,61,89,0.45)]" : "border-border/70 shadow-sm"}`}>
        <Link href="/" aria-label="SMIT BOOTCAMP home" className="shrink-0">
          <Wordmark compact />
        </Link>

        <nav className="hidden items-center gap-0.5 lg:flex" aria-label="Main">
          {links.map((l) => {
            const active = isActive(l.href);
            return (
              <Link key={l.href} href={l.href} aria-current={active ? "page" : undefined} className={`relative rounded-xl px-3 py-2 text-[13.5px] font-medium transition-colors ${active ? "text-royal-dark dark:text-royal" : "text-muted hover:text-primary"}`}>
                {active && (
                  <motion.span layoutId="public-nav-pill" className="absolute inset-0 rounded-xl bg-light-blue" transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 420, damping: 34 }} aria-hidden="true" />
                )}
                <span className="relative z-10">{l.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-1.5 sm:gap-2">
          <InstallApp variant="nav" />
          <Link href="/login" className="btn btn-secondary btn-sm hidden md:inline-flex">Portal Login</Link>
          <Link href="/apply" className="btn btn-primary btn-sm group hidden sm:inline-flex">
            Apply Now <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
          </Link>
          <button className="rounded-xl p-2 text-primary transition hover:bg-light-blue lg:hidden" onClick={() => setOpen((v) => !v)} aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open} aria-controls="mobile-menu">
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      <AnimatePresence>
        {open && (
          <>
            <motion.div className="fixed inset-0 top-[4.75rem] z-30 bg-[#075B49]/30 backdrop-blur-[2px] lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)} />
            <motion.div id="mobile-menu" className="glass absolute left-3 right-3 top-[4.9rem] z-40 overflow-hidden rounded-2xl border border-border p-3 shadow-2xl sm:left-5 sm:right-5 lg:hidden" initial={{ opacity: 0, y: -10, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -8, scale: 0.98 }} transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}>
              <nav className="flex flex-col" aria-label="Mobile">
                {links.map((l, i) => (
                  <motion.div key={l.href} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.03 * i, duration: 0.2 }}>
                    <Link href={l.href} onClick={() => setOpen(false)} className={`flex items-center justify-between rounded-xl px-3.5 py-3 text-sm font-medium transition ${isActive(l.href) ? "bg-light-blue font-semibold text-royal-dark dark:text-royal" : "text-primary hover:bg-light-blue/60"}`}>
                      {l.label}
                      <ArrowRight className="h-3.5 w-3.5 opacity-40" />
                    </Link>
                  </motion.div>
                ))}
              </nav>
              <div className="mt-2 flex flex-col gap-2 border-t border-border px-1 pt-3">
                <InstallApp variant="menu" />
                <Link href="/login" onClick={() => setOpen(false)} className="btn btn-secondary w-full">Portal Login</Link>
                <Link href="/apply" onClick={() => setOpen(false)} className="btn btn-primary w-full">Apply Now</Link>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </header>
  );
}
