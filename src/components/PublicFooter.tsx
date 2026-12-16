import Link from "next/link";
import { Mail, MapPin, ShieldCheck } from "lucide-react";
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
    <footer className="mt-20 border-t border-border bg-card/70">
      <div className="container-page grid gap-10 py-14 md:grid-cols-12">
        <div className="md:col-span-4">
          <Wordmark />
          <p className="mt-4 max-w-xs text-sm leading-relaxed text-muted">
            A complete bootcamp platform for admissions, attendance, academics, projects, verifiable certificates and career support.
          </p>
          <div className="mt-5 space-y-2 text-sm text-muted">
            <p className="flex items-start gap-2.5"><Mail className="mt-0.5 h-4 w-4 shrink-0 text-royal" /> Reach us through the <Link href="/contact" className="font-medium text-royal hover:underline">contact page</Link>.</p>
            <p className="flex items-start gap-2.5"><MapPin className="mt-0.5 h-4 w-4 shrink-0 text-royal" /> Campus details are shared during admissions.</p>
            <p className="flex items-start gap-2.5"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-success" /> Role-based accounts are created by HR only.</p>
          </div>
        </div>
        {columns.map((col) => (
          <div key={col.title} className="md:col-span-2">
            <h4 className="text-xs font-bold uppercase tracking-[0.16em] text-primary">{col.title}</h4>
            <ul className="mt-4 space-y-2.5 text-sm text-muted">
              {col.links.map((l) => (
                <li key={l.href}><Link href={l.href} className="transition hover:text-royal-dark dark:hover:text-royal">{l.label}</Link></li>
              ))}
            </ul>
          </div>
        ))}
        <div className="md:col-span-2">
          <h4 className="text-xs font-bold uppercase tracking-[0.16em] text-primary">Install App</h4>
          <p className="mt-4 text-sm leading-relaxed text-muted">Install the web app from your browser menu. Use the <strong className="font-semibold text-primary">Install App</strong> button in the top bar.</p>
          <Link href="/apply" className="btn btn-primary btn-sm mt-4">Apply Now</Link>
        </div>
      </div>
      <div className="border-t border-border">
        <div className="container-page flex flex-col items-center justify-between gap-2 py-5 text-xs text-muted sm:flex-row">
          <p>© {new Date().getFullYear()} SMIT BOOTCAMP. All rights reserved.</p>
          <p className="font-medium tracking-wide text-primary/70">Learn. Build. Innovate.</p>
        </div>
      </div>
    </footer>
  );
}
