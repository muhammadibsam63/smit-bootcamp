"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Menu, X, LogOut, Bell, ChevronRight, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { Wordmark, LogoMark } from "@/components/Logo";
import { InstallApp } from "@/components/InstallApp";
import { PageTransition } from "@/components/motion/PageTransition";
import { AiChatWidget } from "@/components/AiChatWidget";

export interface NavItem { label: string; href: string; icon?: React.ReactNode; group?: string; }
export type DashRole = "hr" | "staff" | "mentor" | "student";

const ROLE_META: Record<DashRole, { label: string; sub: string; avatar: string; ring: string }> = {
  hr: { label: "HR Command Center", sub: "People, academics & operations", avatar: "from-[#1256B8] to-[#1769E0]", ring: "bg-[#1256B8]/10 text-[#1256B8] dark:text-[#7bb3e6]" },
  staff: { label: "Staff Workspace", sub: "Admissions, students & support", avatar: "from-[#16A36A] to-[#3aab88]", ring: "bg-[#16A36A]/10 text-[#16A36A] dark:text-[#6fd0b1]" },
  mentor: { label: "Mentor Studio", sub: "Batches, teaching & grading", avatar: "from-[#d3953a] to-[#e3a94f]", ring: "bg-[#e3a94f]/15 text-[#a8701f] dark:text-[#ecc27f]" },
  student: { label: "Student Portal", sub: "Your learning journey", avatar: "from-[#1256B8] to-[#1769E0]", ring: "bg-[#1256B8]/10 text-[#1256B8] dark:text-[#7bb3e6]" },
};

export function DashboardLayout({ title, nav, role = "student", children }: { title: string; nav: NavItem[]; role?: DashRole; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [desktopCollapsed, setDesktopCollapsed] = useState(false);
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const reduce = useReducedMotion();
  const meta = ROLE_META[role] || ROLE_META.student;

  const active = (href: string) => pathname === href || (href !== "/hr" && href !== "/staff" && href !== "/mentor" && href !== "/student" && pathname.startsWith(href + "/"));
  const activeItem = useMemo(() => nav.find((n) => active(n.href)) || nav[0], [nav, pathname]); // eslint-disable-line react-hooks/exhaustive-deps

  const initials = (user?.name || "U").split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase();

  useEffect(() => { setOpen(false); }, [pathname]);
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

  const renderSidebar = (collapsed = false) => (
    <>
      <div className={`flex items-center gap-2.5 border-b border-border px-4 py-4 ${collapsed ? "justify-center px-2" : ""}`}>
        {collapsed ? (
          <Link href="/" aria-label="SMIT BOOTCAMP home"><LogoMark className="h-9 w-9" /></Link>
        ) : (
          <Link href="/" aria-label="SMIT BOOTCAMP home" className="min-w-0"><Wordmark compact /></Link>
        )}
      </div>

      {!collapsed && (
        <div className="px-4 pt-4">
          <div className={`flex items-center gap-2 rounded-xl px-3 py-2 ${meta.ring}`}>
            <span className={`flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br ${meta.avatar} text-[10px] font-extrabold text-white`}>{role.toUpperCase()}</span>
            <div className="min-w-0 leading-tight">
              <p className="truncate text-[12px] font-bold text-primary">{meta.label}</p>
              <p className="truncate text-[10px] text-muted">{meta.sub}</p>
            </div>
          </div>
        </div>
      )}

      <nav className="flex-1 space-y-4 overflow-y-auto px-3 py-4" aria-label={`${title} navigation`}>
        {groups.map((g, gi) => (
          <div key={g.name + gi}>
            {g.name && !collapsed && <p className="mb-1.5 px-3 text-[10px] font-bold uppercase tracking-[0.16em] text-muted/80">{g.name}</p>}
            {g.name && collapsed && gi > 0 && <div className="mx-auto mb-2 h-px w-6 bg-border" />}
            <div className="space-y-0.5">
              {g.items.map((n) => {
                const isActive = active(n.href);
                return (
                  <Link
                    key={n.href} href={n.href} onClick={() => setOpen(false)} aria-current={isActive ? "page" : undefined} title={collapsed ? n.label : undefined}
                    className={`group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13.5px] transition-colors ${collapsed ? "justify-center px-2" : ""} ${isActive ? "font-semibold text-white shadow-[0_10px_22px_-10px_rgba(23,105,224,0.8)]" : "font-medium text-muted hover:bg-light-blue/60 hover:text-primary"}`}
                  >
                    {isActive && (
                      <motion.span layoutId="dash-active-pill" className="absolute inset-0 rounded-xl bg-gradient-to-r from-[#0B1F3A] via-[#1256B8] to-[#1769E0]" transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 420, damping: 34 }} aria-hidden="true" />
                    )}
                    {isActive && <span className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-royal" aria-hidden="true" />}
                    <span className={`relative z-10 shrink-0 transition-transform duration-200 group-hover:scale-110 ${isActive ? "text-white" : ""}`}>{n.icon}</span>
                    {!collapsed && <span className="relative z-10 flex-1 truncate">{n.label}</span>}
                    {!collapsed && isActive && <ChevronRight className="relative z-10 h-3.5 w-3.5" />}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className={`space-y-1.5 border-t border-border p-3 ${collapsed ? "px-2" : ""}`}>
        {!collapsed && (
          <div className="flex items-center gap-3 rounded-xl bg-light-blue/60 px-3 py-2.5">
            <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br ${meta.avatar} text-xs font-extrabold text-white shadow-sm`}>{initials}</span>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-primary">{user?.name || "User"}</p>
              <p className="truncate text-[10.5px] uppercase tracking-[0.1em] text-muted">{user?.role || role}</p>
            </div>
          </div>
        )}
        {!collapsed && <InstallApp variant="menu" />}
        <button onClick={logout} className={`flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm text-muted transition hover:bg-[#c94747]/8 hover:text-danger ${collapsed ? "justify-center px-2" : ""}`} title={collapsed ? "Sign out" : undefined}>
          <LogOut className="h-4 w-4" />{!collapsed && "Sign out"}
        </button>
      </div>
    </>
  );

  return (
    <div className="flex min-h-screen bg-bg">
      <aside className={`sticky top-0 hidden h-screen shrink-0 flex-col border-r border-border bg-gradient-to-b from-card via-card to-light-blue/50 transition-[width] duration-300 lg:flex ${desktopCollapsed ? "w-[4.75rem]" : "w-[16.5rem]"}`}>
        {renderSidebar(desktopCollapsed)}
      </aside>

      <AnimatePresence>
        {open && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <motion.div className="absolute inset-0 bg-[#0B1F3A]/45 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)} />
            <motion.aside className="absolute bottom-0 left-0 top-0 flex w-[17.5rem] max-w-[86vw] flex-col rounded-r-[1.5rem] border-r border-border bg-card shadow-2xl" initial={{ x: "-100%" }} animate={{ x: 0 }} exit={{ x: "-100%" }} transition={{ type: "spring", stiffness: 380, damping: 36 }}>
              <button onClick={() => setOpen(false)} className="absolute right-3 top-4 z-10 rounded-xl p-1.5 text-muted hover:bg-light-blue hover:text-primary" aria-label="Close menu"><X className="h-5 w-5" /></button>
              {renderSidebar(false)}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-40 flex items-center justify-between gap-2 border-b border-border/80 bg-card/85 px-3 py-3 shadow-[0_10px_30px_-18px_rgba(11,31,58,0.35)] backdrop-blur-xl sm:gap-3 sm:px-5 md:px-6">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <button className="rounded-xl p-2 text-primary transition hover:bg-light-blue lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu"><Menu className="h-5 w-5" /></button>
            <button className="hidden rounded-xl p-2 text-muted transition hover:bg-light-blue hover:text-primary lg:inline-flex" onClick={() => setDesktopCollapsed((v) => !v)} aria-label={desktopCollapsed ? "Expand sidebar" : "Collapse sidebar"}>
              {desktopCollapsed ? <PanelLeftOpen className="h-5 w-5" /> : <PanelLeftClose className="h-5 w-5" />}
            </button>
            <div className="min-w-0">
              <h1 className="truncate font-display text-[16px] font-extrabold tracking-tight text-primary sm:text-[17px] md:text-lg">{activeItem?.label || title}</h1>
              <p className="truncate text-[11px] text-muted sm:hidden">{meta.label}</p>
              <p className="hidden truncate text-[11.5px] text-muted sm:block">{meta.label} · {new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <Link href="/notifications" className="relative rounded-xl p-2 text-muted transition hover:bg-light-blue hover:text-primary" aria-label="Notifications">
              <Bell className="h-5 w-5" />
            </Link>
            <div className="flex items-center gap-2 rounded-full border border-border bg-card py-1 pl-1 pr-1 sm:pr-3.5">
              <span className={`flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br ${meta.avatar} text-[10px] font-extrabold text-white shadow-sm sm:h-7 sm:w-7`}>{initials}</span>
              <div className="hidden leading-tight sm:block">
                <p className="max-w-[9rem] truncate text-xs font-bold text-primary">{user?.name}</p>
                <p className="text-[9.5px] font-semibold uppercase tracking-[0.12em] text-muted">{role}</p>
              </div>
            </div>
          </div>
        </header>

        <main className="relative flex-1 overflow-hidden p-3.5 sm:p-5 md:p-6 lg:p-8">
          <div className="pointer-events-none absolute inset-0 bg-dots opacity-40" aria-hidden="true" />
          <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-[#1769E0]/8 blur-3xl" aria-hidden="true" />
          <div className="pointer-events-none absolute -left-20 bottom-0 h-64 w-64 rounded-full bg-[#e3a94f]/8 blur-3xl" aria-hidden="true" />
          <div className="relative mx-auto w-full max-w-7xl">
            <PageTransition>{children}</PageTransition>
          </div>
        </main>
      </div>
      <AiChatWidget />
    </div>
  );
}
