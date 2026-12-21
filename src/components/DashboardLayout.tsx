"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Menu, X, LogOut, Bell, CalendarDays, ChevronDown, ChevronRight, PanelLeftClose, PanelLeftOpen, Search, Settings, UserRound, GraduationCap, BookOpen, Briefcase, ShieldCheck } from "@/components/icons";
import { useAuth } from "@/components/AuthContext";
import { Wordmark, LogoMark } from "@/components/Logo";
import { InstallApp } from "@/components/InstallApp";
import { PageTransition } from "@/components/motion/PageTransition";
import { AiChatWidget } from "@/components/AiChatWidget";

export interface NavItem { label: string; href: string; icon?: React.ReactNode; group?: string; }
export type DashRole = "hr" | "staff" | "mentor" | "student";

const ROLE_META: Record<DashRole, { label: string; sub: string; avatar: string; Icon: typeof GraduationCap }> = {
  hr: { label: "HR Command Center", sub: "People, academics & operations", avatar: "from-[#E5B94F] to-[#F2D58A] !text-[#075443]", Icon: ShieldCheck },
  staff: { label: "Staff Workspace", sub: "Admissions, students & support", avatar: "from-[#DDEFE7] to-[#9FD8C0] !text-[#075443]", Icon: Briefcase },
  mentor: { label: "Mentor Studio", sub: "Batches, teaching & grading", avatar: "from-[#E5B94F] to-[#F2D58A] !text-[#075443]", Icon: BookOpen },
  student: { label: "Student Portal", sub: "Your learning journey", avatar: "from-[#DDEFE7] to-[#E5B94F] !text-[#075443]", Icon: GraduationCap },
};

/** Real profile photo when available, initials tile otherwise (incl. load error). */
function UserAvatar({ src, initials, gradient, className, textClassName }: { src?: string | null; initials: string; gradient: string; className: string; textClassName: string }) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  if (src && failedSrc !== src) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={src} alt="" onError={() => setFailedSrc(src)} className={`${className} shrink-0 rounded-full object-cover shadow-sm ring-1 ring-white/25`} />
    );
  }
  return <span className={`flex ${className} shrink-0 items-center justify-center rounded-full bg-gradient-to-br ${gradient} ${textClassName} font-extrabold text-white shadow-sm`}>{initials}</span>;
}

const ROLE_LINKS: Record<DashRole, { profile?: string; settings: string }> = {
  hr: { profile: "/hr/profile", settings: "/hr/settings" },
  staff: { settings: "/staff/settings" },
  mentor: { settings: "/mentor/settings" },
  student: { profile: "/student/profile", settings: "/student/settings" },
};

export function DashboardLayout({ title, nav, role = "student", children }: { title: string; nav: NavItem[]; role?: DashRole; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [desktopCollapsed, setDesktopCollapsed] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [searchFocused, setSearchFocused] = useState(false);
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const reduce = useReducedMotion();
  const meta = ROLE_META[role] || ROLE_META.student;

  const active = (href: string) => pathname === href || (href !== "/hr" && href !== "/staff" && href !== "/mentor" && href !== "/student" && pathname.startsWith(href + "/"));
  const activeItem = useMemo(() => nav.find((n) => active(n.href)) || nav[0], [nav, pathname]); // eslint-disable-line react-hooks/exhaustive-deps

  const initials = (user?.name || "U").split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase();

  useEffect(() => { setOpen(false); setProfileOpen(false); setSearch(""); }, [pathname]);
  // Restore the saved sidebar preference after mount (localStorage is client-only).
  useEffect(() => { try { setDesktopCollapsed(localStorage.getItem("smit-sidebar-collapsed") === "1"); } catch { /* storage unavailable */ } }, []); // eslint-disable-line react-hooks/set-state-in-effect
  const toggleCollapsed = () => setDesktopCollapsed((v) => { try { localStorage.setItem("smit-sidebar-collapsed", v ? "0" : "1"); } catch { /* storage unavailable */ } return !v; });
  const searchResults = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q ? nav.filter((n) => n.label.toLowerCase().includes(q)).slice(0, 6) : [];
  }, [nav, search]);
  const todayKarachi = new Date().toLocaleDateString("en-GB", { timeZone: "Asia/Karachi", weekday: "long", day: "numeric", month: "long", year: "numeric" });
  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [open]);

  const groups = useMemo(() => {
    const out: { name: string; items: NavItem[] }[] = [];
    nav.forEach((n) => {
      const name = n.group || "";
      const last = out[out.length - 1];
      if (last && last.name === name) last.items.push(n);
      else out.push({ name, items: [n] });
    });
    return out;
  }, [nav]);

  const renderSidebar = (collapsed = false, drawer = false) => (
    <>
      <div className={`flex items-center gap-2.5 border-b border-white/10 px-4 py-4 ${collapsed ? "justify-center px-2" : ""} ${drawer ? "pr-14" : ""}`}>
        {collapsed ? (
          <Link href="/" aria-label="SMIT BOOTCAMP home"><LogoMark className="h-9 w-9" /></Link>
        ) : (
          <Link href="/" aria-label="SMIT BOOTCAMP home" className="min-w-0"><Wordmark compact light /></Link>
        )}
      </div>

      {collapsed ? (
        <div className="flex justify-center px-2 pt-4">
          <span title={`${meta.label} — ${meta.sub}`} aria-label={`${meta.label}: ${meta.sub}`} className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-white/10 bg-gradient-to-br ${meta.avatar} shadow-[0_12px_24px_-12px_rgba(0,0,0,0.55)] ring-1 ring-white/15 transition hover:ring-white/30`}>
            <meta.Icon className="h-5 w-5" />
          </span>
        </div>
      ) : (
        <div className="px-4 pt-4">
          <div className="flex items-center gap-3.5 rounded-2xl border border-white/10 bg-white/[0.07] px-4 py-3.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_16px_32px_-20px_rgba(0,0,0,0.6)] transition-colors duration-200 hover:border-white/15 hover:bg-white/10">
            <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br ${meta.avatar} shadow-[0_12px_24px_-12px_rgba(0,0,0,0.55)] ring-1 ring-white/20`} aria-hidden="true">
              <meta.Icon className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold leading-snug text-white" title={meta.label}>{meta.label}</p>
              <p className="mt-0.5 truncate text-[11.5px] leading-snug text-[#DDEFE7]/85" title={meta.sub}>{meta.sub}</p>
            </div>
          </div>
        </div>
      )}

      <nav className="flex-1 space-y-4 overflow-y-auto px-3 py-4" aria-label={`${title} navigation`}>
        {groups.map((g, gi) => (
          <div key={g.name + gi}>
            {g.name && !collapsed && <p className="mb-1.5 px-3 text-[10px] font-bold uppercase tracking-[0.16em] text-[#DDEFE7]/70">{g.name}</p>}
            {g.name && collapsed && gi > 0 && <div className="mx-auto mb-2 h-px w-6 bg-white/15" />}
            <div className="space-y-0.5">
              {g.items.map((n) => {
                const isActive = active(n.href);
                return (
                  <Link
                    key={n.href} href={n.href} onClick={() => setOpen(false)} aria-current={isActive ? "page" : undefined} title={collapsed ? n.label : undefined}
                    className={`group relative flex min-h-[2.75rem] items-center gap-3 rounded-xl px-3 py-2.5 text-[13.5px] transition-colors ${collapsed ? "justify-center px-2" : ""} ${isActive ? "font-bold text-[#075443] shadow-[0_10px_22px_-12px_rgba(242,213,138,0.65)]" : "font-medium text-white/80 hover:translate-x-0.5 hover:bg-white/10 hover:text-white"}`}
                  >
                    {isActive && (
                      <motion.span layoutId="dash-active-pill" className="absolute inset-0 rounded-xl bg-gradient-to-r from-[#F7F7F1] to-[#F2D58A]" transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 420, damping: 34 }} aria-hidden="true" />
                    )}
                    {isActive && <span className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-[#087A60]" aria-hidden="true" />}
                    <span className={`relative z-10 flex w-5 shrink-0 items-center justify-center transition-transform duration-200 group-hover:scale-110 ${isActive ? "text-[#075443]" : "text-[#DDEFE7]"}`}>{n.icon}</span>
                    {!collapsed && <span className="relative z-10 min-w-0 flex-1 truncate">{n.label}</span>}
                    {!collapsed && isActive && <ChevronRight className="relative z-10 h-3.5 w-3.5" />}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className={`space-y-1.5 border-t border-white/10 p-3 ${collapsed ? "px-2" : ""}`}>
        {collapsed ? (
          <div className="flex justify-center" title={`${user?.name || "User"} (${user?.role || role})`}>
            <UserAvatar src={user?.avatarUrl} initials={initials} gradient={meta.avatar} className="h-10 w-10" textClassName="text-xs" />
          </div>
        ) : (
          <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/10 px-3 py-2.5">
            <UserAvatar src={user?.avatarUrl} initials={initials} gradient={meta.avatar} className="h-10 w-10" textClassName="text-xs" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold leading-snug text-white" title={user?.name || "User"}>{user?.name || "User"}</p>
              <p className="truncate text-[10.5px] uppercase leading-snug tracking-[0.1em] text-[#DDEFE7]">{user?.role || role}</p>
            </div>
          </div>
        )}
        {!collapsed && (
          <div className="[&>button]:min-h-10 [&>button]:rounded-xl [&>button]:gap-2.5">
            <InstallApp variant="menu" />
          </div>
        )}
        <button onClick={logout} className={`flex min-h-10 w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-white/75 transition hover:bg-white/10 hover:text-white ${collapsed ? "justify-center px-2" : ""}`} title={collapsed ? "Sign out" : undefined}>
          <LogOut className="h-4 w-4 shrink-0" />{!collapsed && <span className="truncate">Sign out</span>}
        </button>
      </div>
    </>
  );

  return (
    <div className="flex min-h-screen bg-bg">
      <aside className={`sidebar-emerald sticky top-0 hidden h-screen shrink-0 flex-col transition-[width] duration-300 lg:flex ${desktopCollapsed ? "w-[4.75rem]" : "w-[16.5rem]"}`}>
        {renderSidebar(desktopCollapsed)}
      </aside>

      <AnimatePresence>
        {open && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <motion.div className="absolute inset-0 bg-[#075443]/50 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)} />
            <motion.aside className="sidebar-emerald absolute bottom-0 left-0 top-0 flex w-[min(17.5rem,86vw)] flex-col rounded-r-[1.5rem] shadow-2xl" initial={{ x: "-100%" }} animate={{ x: 0 }} exit={{ x: "-100%" }} transition={{ type: "spring", stiffness: 380, damping: 36 }}>
              <button onClick={() => setOpen(false)} className="absolute right-3 top-3 z-10 flex h-10 w-10 items-center justify-center rounded-xl text-white/70 transition hover:bg-white/10 hover:text-white" aria-label="Close menu"><X className="h-5 w-5" /></button>
              {renderSidebar(false, true)}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-40 flex items-center justify-between gap-2 border-b border-border/80 bg-card/85 px-3 py-3 shadow-[0_10px_30px_-18px_rgba(7,84,67,0.35)] backdrop-blur-xl sm:gap-3 sm:px-5 md:px-6">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <button className="rounded-xl p-2 text-primary transition hover:bg-light-blue lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu"><Menu className="h-5 w-5" /></button>
            <button className="hidden rounded-xl p-2 text-muted transition hover:bg-light-blue hover:text-primary lg:inline-flex" onClick={toggleCollapsed} aria-label={desktopCollapsed ? "Expand sidebar" : "Collapse sidebar"}>
              {desktopCollapsed ? <PanelLeftOpen className="h-5 w-5" /> : <PanelLeftClose className="h-5 w-5" />}
            </button>
            <div className="min-w-0">
              <p className="hidden items-center gap-1 truncate text-[11px] font-semibold text-muted md:flex" aria-label="Breadcrumb">
                <span>{meta.label}</span>
                <ChevronRight className="h-3 w-3 shrink-0 text-accent-dark" />
                <span className="text-royal-dark">{activeItem?.label || title}</span>
              </p>
              <h1 className="truncate font-display text-[16px] font-extrabold tracking-tight text-primary sm:text-[17px] md:text-lg">{activeItem?.label || title}</h1>
              <p className="truncate text-[11px] text-muted sm:hidden">{meta.label}</p>
              <p className="hidden items-center gap-1.5 truncate text-[11.5px] text-muted sm:flex md:hidden"><CalendarDays className="h-3.5 w-3.5 shrink-0" />{todayKarachi}</p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <div className="relative hidden xl:block">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => setTimeout(() => setSearchFocused(false), 150)}
                onKeyDown={(e) => { if (e.key === "Escape") { setSearch(""); e.currentTarget.blur(); } }}
                placeholder="Search pages…"
                aria-label="Search dashboard pages"
                className="w-52 rounded-full border border-border bg-ivory py-2 pl-9 pr-3 text-sm text-charcoal outline-none transition placeholder:text-muted focus:w-64 focus:border-royal focus:bg-white focus:ring-4 focus:ring-royal/15"
              />
              {searchFocused && search.trim() && (
                <div className="absolute right-0 top-full z-50 mt-2 w-64 overflow-hidden rounded-2xl border border-border bg-white p-1.5 shadow-[0_24px_50px_-20px_rgba(7,84,67,0.45)]">
                  {searchResults.length ? searchResults.map((n) => (
                    <Link key={n.href} href={n.href} className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-charcoal transition hover:bg-pale-mint hover:text-deep-emerald">
                      <span className="shrink-0 text-royal">{n.icon}</span>
                      <span className="truncate">{n.label}</span>
                    </Link>
                  )) : <p className="px-3 py-2.5 text-sm text-muted">No pages match “{search.trim()}”.</p>}
                </div>
              )}
            </div>
            <p className="mr-1 hidden items-center gap-1.5 rounded-full border border-border bg-pale-mint px-3 py-1.5 text-[11.5px] font-semibold text-deep-emerald lg:flex">
              <CalendarDays className="h-3.5 w-3.5 text-royal" />{todayKarachi}
            </p>
            <Link href="/notifications" className="relative rounded-xl p-2 text-muted transition hover:bg-light-blue hover:text-primary" aria-label="Notifications">
              <Bell className="h-5 w-5" />
            </Link>
            <div className="relative">
              <button
                type="button"
                onClick={() => setProfileOpen((v) => !v)}
                aria-haspopup="menu"
                aria-expanded={profileOpen}
                aria-label="Open profile menu"
                className="flex items-center gap-2 rounded-full border border-border bg-card py-1 pl-1 pr-1.5 transition hover:border-royal/40 hover:bg-pale-mint sm:pr-2.5"
              >
                <UserAvatar src={user?.avatarUrl} initials={initials} gradient={meta.avatar} className="h-8 w-8 sm:h-7 sm:w-7" textClassName="text-[10px]" />
                <span className="hidden leading-tight sm:block">
                  <span className="block max-w-[9rem] truncate text-left text-xs font-bold text-primary">{user?.name}</span>
                  <span className="block text-left text-[9.5px] font-semibold uppercase tracking-[0.12em] text-muted">{role}</span>
                </span>
                <ChevronDown className={`hidden h-3.5 w-3.5 text-muted transition-transform sm:block ${profileOpen ? "rotate-180" : ""}`} />
              </button>
              {profileOpen && (
                <>
                  <button type="button" aria-label="Close profile menu" className="fixed inset-0 z-40 cursor-default" onClick={() => setProfileOpen(false)} />
                  <div role="menu" className="absolute right-0 top-full z-50 mt-2 w-60 overflow-hidden rounded-2xl border border-border bg-white p-1.5 shadow-[0_24px_50px_-20px_rgba(7,84,67,0.45)]">
                    <div className="border-b border-border px-3 py-2.5">
                      <p className="truncate text-sm font-bold text-charcoal">{user?.name || "User"}</p>
                      <p className="truncate text-xs text-muted">{user?.email || meta.label}</p>
                    </div>
                    {ROLE_LINKS[role].profile && (
                      <Link role="menuitem" href={ROLE_LINKS[role].profile} className="mt-1 flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-charcoal transition hover:bg-pale-mint hover:text-deep-emerald">
                        <UserRound className="h-4 w-4 text-royal" /> My Profile
                      </Link>
                    )}
                    <Link role="menuitem" href={ROLE_LINKS[role].settings} className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-charcoal transition hover:bg-pale-mint hover:text-deep-emerald">
                      <Settings className="h-4 w-4 text-royal" /> Settings
                    </Link>
                    <button role="menuitem" type="button" onClick={logout} className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-medium text-charcoal transition hover:bg-pale-mint hover:text-deep-emerald">
                      <LogOut className="h-4 w-4 text-royal" /> Sign out
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </header>

        <main className="relative flex-1 overflow-hidden p-3.5 sm:p-5 md:p-6 lg:p-8">
          <div className="pointer-events-none absolute inset-0 bg-dots opacity-40" aria-hidden="true" />
          <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-[#DDEFE7]/25 blur-3xl" aria-hidden="true" />
          <div className="pointer-events-none absolute -left-20 bottom-0 h-64 w-64 rounded-full bg-[#E5B94F]/10 blur-3xl" aria-hidden="true" />
          <div className="relative mx-auto w-full max-w-7xl">
            <PageTransition>{children}</PageTransition>
          </div>
        </main>
      </div>
      <AiChatWidget />
    </div>
  );
}
