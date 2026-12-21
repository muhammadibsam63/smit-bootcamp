import Link from "next/link";
import { faGithub, faInstagram, faLinkedinIn, faWhatsapp } from "@fortawesome/free-brands-svg-icons";
import { ArrowRight, Download, FontAwesomeIcon, Mail, MapPin, ShieldCheck } from "@/components/icons";
import { Wordmark } from "@/components/Logo";
import { InstallApp } from "@/components/InstallApp";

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

const socials = [
  { href: "https://www.instagram.com/muhammad_ibsam_09/", label: "SMIT BOOTCAMP on Instagram", icon: faInstagram },
  { href: "https://github.com/muhammadibsam63", label: "SMIT BOOTCAMP on GitHub", icon: faGithub },
  { href: "https://www.linkedin.com/in/muhammad-ibsam-7582363a6/", label: "SMIT BOOTCAMP on LinkedIn", icon: faLinkedinIn },
  { href: "https://wa.me/923228742404", label: "Chat with SMIT BOOTCAMP on WhatsApp", icon: faWhatsapp },
];

function ColumnHeading({ children }: { children: React.ReactNode }) {
  return (
    <h4 className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-white">
      <span className="h-1 w-4 shrink-0 rounded-full bg-gradient-to-r from-[#E5B94F] to-[#DDEFE7]" aria-hidden="true" />
      {children}
    </h4>
  );
}

export function PublicFooter() {
  return (
    <footer className="hero-emerald relative mt-24 overflow-hidden">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#E5B94F]/70 to-transparent" aria-hidden="true" />
      <div className="pointer-events-none absolute -top-32 left-1/2 h-64 w-[48rem] max-w-none -translate-x-1/2 rounded-full bg-[#E5B94F]/10 blur-3xl" aria-hidden="true" />

      <div className="container-page relative grid gap-x-8 gap-y-12 py-14 sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_1.1fr_1.4fr] lg:py-16">
        {/* Brand */}
        <div className="sm:col-span-2 lg:col-span-1">
          <Wordmark light />
          <p className="mt-4 max-w-xs text-sm leading-relaxed text-white/75">
            A complete bootcamp platform for admissions, attendance, academics, projects, verifiable certificates and career support.
          </p>
          <div className="mt-6 flex items-center gap-2.5">
            {socials.map((s) => (
              <a
                key={s.href}
                href={s.href}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={s.label}
                className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 text-base text-[#DDEFE7] ring-1 ring-white/10 transition duration-200 hover:-translate-y-0.5 hover:bg-[#E5B94F] hover:text-[#075443] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F2D58A]"
              >
                <FontAwesomeIcon icon={s.icon} aria-hidden />
              </a>
            ))}
          </div>
          <div className="mt-6 space-y-2.5 text-sm text-white/75">
            <p className="flex items-start gap-2.5">
              <Mail className="mt-0.5 h-4 w-4 shrink-0 text-[#DDEFE7]" />
              <span>Reach us through the <Link href="/contact" className="font-medium text-[#F2D58A] hover:underline">contact page</Link>.</span>
            </p>
            <p className="flex items-start gap-2.5">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#DDEFE7]" />
              <span>Campus details are shared during admissions.</span>
            </p>
            <p className="flex items-start gap-2.5">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#DDEFE7]" />
              <span>Role-based accounts are created by HR only.</span>
            </p>
          </div>
        </div>

        {/* Explore / Resources / Access & Legal */}
        {columns.map((col) => (
          <nav key={col.title} aria-label={`Footer — ${col.title}`}>
            <ColumnHeading>{col.title}</ColumnHeading>
            <ul className="mt-5 space-y-2.5 text-sm text-white/75">
              {col.links.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className="group inline-flex items-center gap-1 py-0.5 transition hover:text-[#F2D58A]">
                    {l.label}
                    <ArrowRight className="h-3 w-3 -translate-x-1 opacity-0 transition group-hover:translate-x-0 group-hover:opacity-100" />
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}

        {/* Get the App */}
        <div className="sm:col-span-2 lg:col-span-1">
          <ColumnHeading>Get the App</ColumnHeading>
          <p className="mt-5 text-sm leading-relaxed text-white/75">
            Download the Android app, or install the web app (PWA) on your home screen.
          </p>
          <div className="mt-5 space-y-3">
            <a
              href="/downloads/smit-bootcamp-android.apk"
              download
              className="flex min-h-12 w-full items-center justify-center gap-2.5 rounded-xl bg-[#E5B94F] px-4 py-3 text-center text-sm font-bold leading-snug text-[#075443] shadow-[0_14px_28px_-14px_rgba(229,185,79,0.9)] transition hover:bg-[#F2D58A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F2D58A] active:translate-y-px"
            >
              <Download className="h-4.5 w-4.5 shrink-0" />
              Download Android App (.APK)
            </a>
            <InstallApp variant="footer" />
          </div>
          <Link href="/apply" className="group mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-[#F2D58A] hover:underline">
            Apply Now <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
          </Link>
        </div>
      </div>

      <div className="relative border-t border-white/10 bg-[#075443]/60">
        <div className="container-page flex flex-col items-center justify-between gap-2 py-5 text-center text-xs text-white/75 sm:flex-row sm:text-left">
          <p>© {new Date().getFullYear()} SMIT BOOTCAMP. All rights reserved.</p>
          <p className="font-display font-semibold tracking-wide text-[#DDEFE7]">Learn · Build · Innovate</p>
          <p>Made with care by BMS MD.Ibsam</p>
        </div>
      </div>
    </footer>
  );
}
