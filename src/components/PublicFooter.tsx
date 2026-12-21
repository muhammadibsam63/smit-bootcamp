import Link from "next/link";
import { Mail, MapPin, ShieldCheck, ArrowRight, GraduationCap, Sparkles } from "@/components/icons";
import { Wordmark } from "@/components/Logo";

const columns = [
  {
    title: "Explore",
    links: [
      { href: "/about", label: "About" },
      { href: "/bootcamps", label: "Bootcamps" },
      { href: "/mentors", label: "Mentors" },
      { href: "/projects", label: "Student Projects" },
      { href: "/events", label: "Events" },
    ],
  },
  {
    title: "Resources",
    links: [
      { href: "/sponsors", label: "Sponsors" },
      { href: "/achievements", label: "Achievements" },
      { href: "/news", label: "News" },
      { href: "/verify", label: "Verify Certificate" },
      { href: "/faq", label: "FAQ" },
    ],
  },
  {
    title: "Access & Legal",
    links: [
      { href: "/login", label: "Portal Login" },
      { href: "/apply", label: "Apply Now" },
      { href: "/contact", label: "Contact" },
      { href: "/privacy", label: "Privacy Policy" },
      { href: "/terms", label: "Terms of Use" },
      { href: "/accessibility", label: "Accessibility" },
    ],
  },
];

export function PublicFooter() {
  return (
    <footer className="hero-emerald relative mt-24 overflow-hidden">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#F5C45E]/70 to-transparent" aria-hidden="true" />
      <div className="pointer-events-none absolute -top-32 left-1/2 h-64 w-[48rem] -translate-x-1/2 rounded-full bg-[#F5C45E]/10 blur-3xl" aria-hidden="true" />

      <div className="container-page relative grid gap-12 py-16 md:grid-cols-12">
        <div className="md:col-span-4">
          <Wordmark light />
          <p className="mt-4 max-w-xs text-sm leading-relaxed text-white/70">
            A complete bootcamp platform for admissions, attendance, academics, projects, verifiable certificates and career support.
          </p>
          <div className="mt-6 flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 text-[#B9E5D5]"><GraduationCap className="h-4.5 w-4.5" /></span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F5C45E]/15 text-[#F5C45E]"><Sparkles className="h-4.5 w-4.5" /></span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 text-[#B9E5D5]"><ShieldCheck className="h-4.5 w-4.5" /></span>
          </div>
          <div className="mt-6 space-y-2.5 text-sm text-white/70">
            <p className="flex items-start gap-2.5"><Mail className="mt-0.5 h-4 w-4 shrink-0 text-[#B9E5D5]" /> Reach us through the <Link href="/contact" className="font-medium text-[#F5C45E] hover:underline">contact page</Link>.</p>
            <p className="flex items-start gap-2.5"><MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#B9E5D5]" /> Campus details are shared during admissions.</p>
            <p className="flex items-start gap-2.5"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-success" /> Role-based accounts are created by HR only.</p>
          </div>
        </div>

        {columns.map((col) => (
          <div key={col.title} className="md:col-span-2">
            <h4 className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-white"><span className="h-1 w-4 rounded-full bg-gradient-to-r from-[#F5C45E] to-[#B9E5D5]" aria-hidden="true" />{col.title}</h4>
            <ul className="mt-5 space-y-2.5 text-sm text-white/70">
              {col.links.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className="group inline-flex items-center gap-1 transition hover:text-[#F5C45E]">
                    {l.label}
                    <ArrowRight className="h-3 w-3 -translate-x-1 opacity-0 transition group-hover:translate-x-0 group-hover:opacity-100" />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}

        <div className="md:col-span-2">
          <h4 className="text-xs font-bold uppercase tracking-[0.18em] text-white">Get the App</h4>
          <p className="mt-5 text-sm leading-relaxed text-white/70">Download the Android app (.apk), or use the <strong className="font-semibold text-white">Install App</strong> button in the top bar for the web app (PWA).</p>
          <a href="/downloads/smit-bootcamp-android.apk" download className="btn btn-accent btn-sm mt-5 w-full">
            Download Android App (.APK)
          </a>
          <Link href="/apply" className="btn btn-outline-light btn-sm mt-2 w-full group">Apply Now <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" /></Link>
        </div>
      </div>

      <div className="border-t border-white/10 bg-black/20">
        <div className="container-page flex flex-col items-center justify-between gap-2 py-5 text-xs text-white/70 sm:flex-row">
          <p>© {new Date().getFullYear()} SMIT BOOTCAMP. All rights reserved.</p>
          <p className="font-display font-semibold tracking-wide text-[#B9E5D5]">Learn · Build · Innovate</p>
        </div>
      </div>
    </footer>
  );
}
