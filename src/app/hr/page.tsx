"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Users, GraduationCap, BookOpen, ClipboardList, CalendarCheck, Award, ArrowRight, UserPlus, Layers, FileText, ShieldCheck, Sparkles, QrCode, UserCheck, UserX, Clock3 } from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, CartesianGrid } from "recharts";
import { Badge } from "@/components/ui/Badge";
import { CountUp } from "@/components/motion/CountUp";
import { StaggerGroup, StaggerItem, Reveal } from "@/components/motion/Reveal";

const PIE_COLORS = ["#2868a8", "#397fc1", "#e3a94f", "#26896a", "#7c6bb8", "#c94747", "#5aa0dc"];

export default function HrOverview() {
  const [stats, setStats] = useState<any>(null);
  const [apps, setApps] = useState<any[]>([]);
  const [roster, setRoster] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [qrUrl, setQrUrl] = useState<string | null>(null);
  const [qrToken, setQrToken] = useState<string | null>(null);
  const [qrExpires, setQrExpires] = useState<string | null>(null);
  const [qrLoading, setQrLoading] = useState(false);
  const [qrError, setQrError] = useState("");

  useEffect(() => {
    Promise.all([
      fetch("/api/stats", { credentials: "include" }).then((r) => r.json()),
      fetch("/api/applications", { credentials: "include" }).then((r) => r.json()),
      fetch("/api/attendance/roster", { credentials: "include" }).then((r) => r.json()),
    ]).then(([s, a, r]) => { setStats(s.data); setApps((a.data?.items || []).slice(0, 6)); setRoster(r.data); }).catch(() => {}).finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="space-y-6"><div className="skeleton h-20 w-72" /><div className="grid grid-cols-2 gap-4 lg:grid-cols-4">{[1, 2, 3, 4, 5, 6, 7, 8].map((i) => <div key={i} className="skeleton h-32" />)}</div><div className="skeleton h-72" /></div>;
  const t = stats?.totals || {};
  const cards = [
    { label: "Students", value: t.students ?? 0, icon: Users, tone: "bg-[#2868a8]/10 text-[#2868a8] dark:text-[#7bb3e6]", href: "/hr/users" },
    { label: "Present Today", value: stats?.todayAttendance?.present ?? 0, icon: UserCheck, tone: "bg-[#26896a]/12 text-[#1f755b] dark:text-[#72cfb1]", href: "/hr/attendance" },
    { label: "Late Today", value: stats?.todayAttendance?.late ?? 0, icon: Clock3, tone: "bg-[#e3a94f]/18 text-[#a8701f] dark:text-[#edc283]", href: "/hr/attendance" },
    { label: "Absent Today", value: stats?.todayAttendance?.absent ?? 0, icon: UserX, tone: "bg-[#c94747]/12 text-[#a83a3a] dark:text-[#f0a3a3]", href: "/hr/attendance" },
    { label: "Mentors", value: t.mentors ?? 0, icon: GraduationCap, tone: "bg-[#e3a94f]/18 text-[#a8701f] dark:text-[#edc283]", href: "/hr/users" },
    { label: "Staff", value: t.staff ?? 0, icon: UserPlus, tone: "bg-[#26896a]/12 text-[#1f755b] dark:text-[#72cfb1]", href: "/hr/users" },
    { label: "Bootcamps", value: t.bootcamps ?? 0, icon: BookOpen, tone: "bg-[#397fc1]/12 text-[#2868a8] dark:text-[#7bb3e6]", href: "/hr/bootcamps" },
    { label: "Batches", value: t.batches ?? 0, icon: Layers, tone: "bg-[#7c6bb8]/14 text-[#5f4fa0] dark:text-[#b9aae8]", href: "/hr/batches" },
    { label: "Applications", value: t.applications ?? 0, icon: ClipboardList, tone: "bg-[#e3a94f]/18 text-[#a8701f] dark:text-[#edc283]", href: "/hr/applications" },
    { label: "Enrollments", value: t.enrollments ?? 0, icon: FileText, tone: "bg-[#5aa0dc]/18 text-[#2868a8] dark:text-[#8fc0ee]", href: "/hr/batches" },
    { label: "Certificates", value: t.certificates ?? 0, icon: Award, tone: "bg-[#26896a]/12 text-[#1f755b] dark:text-[#72cfb1]", href: "/hr/certificates" },
  ];
  const pieData = Object.entries(stats?.statusDist || {}).map(([name, value]) => ({ name: name.replace(/_/g, " "), value: Number(value) }));
  const barData = Object.entries(stats?.monthlyEnrollments || {}).map(([name, value]) => ({ name, value: Number(value) }));
  const generateQr = async () => {
    setQrLoading(true); setQrError("");
    try {
      const res = await fetch("/api/attendance/qr-token", { method: "POST", credentials: "include" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not generate QR");
      setQrToken(json.data.token);
      setQrExpires(json.data.expiresAt);
      const QRCode = (await import("qrcode")).default;
      const url = await QRCode.toDataURL(json.data.url, { width: 260, margin: 2, color: { dark: "#203d59", light: "#ffffff" } });
      setQrUrl(url);
    } catch (e: any) { setQrError(e.message || "Could not generate QR"); }
    setQrLoading(false);
  };

  const quickActions = [
    { href: "/hr/users", label: "Manage users", desc: "Create accounts & roles", icon: Users },
    { href: "/hr/applications", label: "Review applications", desc: "Move applicants forward", icon: ClipboardList },
    { href: "/hr/attendance", label: "Attendance policy", desc: "Shift, GPS & corrections", icon: CalendarCheck },
    { href: "/hr/certificates", label: "Certificates", desc: "Issue and verify", icon: Award },
    { href: "/hr/bootcamps", label: "Bootcamps", desc: "Publish programs", icon: BookOpen },
    { href: "/hr/reports", label: "Reports", desc: "Live platform data", icon: ShieldCheck },
  ];

  return (
    <div className="space-y-6 sm:space-y-7">
      <div className="relative overflow-hidden rounded-[1.75rem] bg-gradient-to-br from-[#2868a8] via-[#2f74b7] to-[#397fc1] p-6 text-white shadow-[0_30px_70px_-30px_rgba(40,104,168,0.7)] sm:p-8">
        <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-[#e3a94f]/30 blur-3xl animate-blob" aria-hidden="true" />
        <div className="pointer-events-none absolute -bottom-20 -left-12 h-56 w-56 rounded-full bg-white/15 blur-3xl animate-blob" style={{ animationDelay: "-6s" }} aria-hidden="true" />
        <div className="pointer-events-none absolute inset-0 bg-grid opacity-15" aria-hidden="true" />
        <div className="relative flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-3 py-1 text-xs font-semibold text-white/90 backdrop-blur"><Sparkles className="h-3.5 w-3.5" /> HR Command Center</span>
            <h2 className="mt-3 font-display text-[1.9rem] font-extrabold tracking-[-0.03em] sm:text-[2.4rem]">Platform overview</h2>
            <p className="mt-2 max-w-xl text-sm text-white/80">A live snapshot of people, academics and operations. Every number comes from the database.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/hr/users" className="btn btn-white btn-sm group"><UserPlus className="h-4 w-4" /> New user</Link>
            <Link href="/hr/bootcamps" className="btn btn-outline-light btn-sm"><BookOpen className="h-4 w-4" /> New bootcamp</Link>
          </div>
        </div>
      </div>

      <StaggerGroup className="grid grid-cols-2 gap-3.5 sm:gap-4 lg:grid-cols-4" stagger={0.06}>
        {cards.map((c) => (
          <StaggerItem key={c.label}>
            <Link href={c.href} className="card card-hover group relative flex h-full flex-col overflow-hidden p-4 sm:p-5">
              <span className="pointer-events-none absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-transparent via-royal/60 to-transparent opacity-0 transition-opacity group-hover:opacity-100" aria-hidden="true" />
              <span className={`flex h-11 w-11 items-center justify-center rounded-xl shadow-sm ring-1 ring-black/5 ${c.tone} transition-transform duration-300 group-hover:scale-110`}><c.icon className="h-5 w-5" /></span>
              <p className="mt-4 font-display text-[1.9rem] font-extrabold leading-none tracking-tight text-primary"><CountUp value={c.value} /></p>
              <p className="mt-1.5 text-xs font-semibold text-muted sm:text-[13px]">{c.label}</p>
            </Link>
          </StaggerItem>
        ))}
      </StaggerGroup>

      <div className="grid gap-6 lg:grid-cols-3">
        <Reveal className="lg:col-span-2">
          <div className="card h-full p-5 sm:p-6">
            <div className="mb-4">
              <h3 className="font-display text-[16px] font-bold text-primary">Monthly enrollments</h3>
              <p className="text-xs text-muted">Enrollments created per month.</p>
            </div>
            <div className="h-64">
              {barData.length === 0 ? <div className="flex h-full items-center justify-center text-sm text-muted">No enrollment data yet.</div> : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={barData} margin={{ top: 6, right: 6, left: -18, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: "var(--color-muted)" }} axisLine={false} tickLine={false} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "var(--color-muted)" }} axisLine={false} tickLine={false} />
                    <Tooltip cursor={{ fill: "color-mix(in srgb, var(--color-royal) 8%, transparent)" }} contentStyle={{ background: "var(--color-card)", border: "1px solid var(--color-border)", borderRadius: 12, fontSize: 12, color: "var(--color-primary)" }} />
                    <Bar dataKey="value" fill="#397fc1" radius={[8, 8, 0, 0]} maxBarSize={46} animationDuration={900} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>
        </Reveal>

        <Reveal delay={0.08}>
          <div className="card flex h-full flex-col p-5 sm:p-6">
            <div className="mb-2">
              <h3 className="font-display text-[16px] font-bold text-primary">Attendance rate</h3>
              <p className="text-xs text-muted">Last 7 days · present share</p>
            </div>
            <div className="flex flex-1 flex-col items-center justify-center py-4">
              <div className="relative flex h-40 w-40 items-center justify-center rounded-full" style={{ background: `conic-gradient(#397fc1 ${stats?.attendanceRate ?? 0}%, var(--color-light-blue) 0)` }}>
                <div className="flex h-[7.7rem] w-[7.7rem] flex-col items-center justify-center rounded-full bg-card shadow-inner">
                  <span className="font-display text-3xl font-extrabold text-primary"><CountUp value={stats?.attendanceRate ?? 0} suffix="%" /></span>
                  <span className="text-xs text-muted">present</span>
                </div>
              </div>
              <Link href="/hr/attendance" className="btn btn-secondary btn-sm mt-5"><CalendarCheck className="h-4 w-4" /> Open attendance</Link>
            </div>
          </div>
        </Reveal>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Reveal>
          <div className="card h-full p-5 sm:p-6">
            <div className="mb-4">
              <h3 className="font-display text-[16px] font-bold text-primary">Application status</h3>
              <p className="text-xs text-muted">Distribution of all applications.</p>
            </div>
            <div className="h-60">
              {pieData.length === 0 ? <div className="flex h-full items-center justify-center text-sm text-muted">No applications yet.</div> : (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={pieData} dataKey="value" nameKey="name" outerRadius={84} innerRadius={48} paddingAngle={3} animationDuration={900}>
                      {pieData.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} stroke="var(--color-card)" strokeWidth={2} />)}
                    </Pie>
                    <Tooltip contentStyle={{ background: "var(--color-card)", border: "1px solid var(--color-border)", borderRadius: 12, fontSize: 12, color: "var(--color-primary)" }} />
                  </PieChart>
                </ResponsiveContainer>
              )}
            </div>
            {pieData.length > 0 && (
              <div className="mt-2 flex flex-wrap justify-center gap-x-4 gap-y-1.5 text-xs text-muted">
                {pieData.map((p, i) => <span key={p.name} className="inline-flex items-center gap-1.5 capitalize"><span className="h-2 w-2 rounded-full" style={{ background: PIE_COLORS[i % PIE_COLORS.length] }} />{p.name} ({p.value})</span>)}
              </div>
            )}
          </div>
        </Reveal>

        <Reveal delay={0.08}>
          <div className="card h-full p-5 sm:p-6">
            <div className="mb-3 flex items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-[16px] font-bold text-primary">Recent applications</h3>
                <p className="text-xs text-muted">Latest submissions.</p>
              </div>
              <Link href="/hr/applications" className="text-sm font-semibold text-royal-dark hover:underline dark:text-royal">View all</Link>
            </div>
            {apps.length === 0 ? <p className="py-8 text-center text-sm text-muted">No applications yet.</p> : (
              <div className="space-y-1">
                {apps.map((a) => (
                  <div key={a._id} className="flex items-center justify-between gap-3 rounded-xl px-2.5 py-2.5 transition hover:bg-light-blue/50">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-primary">{a.applicantName}</p>
                      <p className="truncate text-xs text-muted">{a.applicantEmail} · {a.reference}</p>
                    </div>
                    <Badge status={a.status}>{a.status.replace(/_/g, " ")}</Badge>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Reveal>
      </div>

      <Reveal>
        <div className="card p-5 sm:p-6">
          <h3 className="font-display text-[16px] font-bold text-primary">Quick actions</h3>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {quickActions.map((q) => (
              <Link key={q.href} href={q.href} className="group flex items-center gap-3 rounded-2xl border border-border bg-bg/40 p-3.5 transition hover:border-royal/40 hover:bg-light-blue/50">
                <span className="icon-tile h-10 w-10 rounded-xl transition-colors group-hover:bg-royal group-hover:text-white"><q.icon className="h-4.5 w-4.5" /></span>
                <div className="min-w-0 flex-1"><p className="text-sm font-bold text-primary">{q.label}</p><p className="truncate text-xs text-muted">{q.desc}</p></div>
                <ArrowRight className="h-4 w-4 shrink-0 text-muted transition-transform group-hover:translate-x-1" />
              </Link>
            ))}
          </div>
        </div>
      </Reveal>

      <div className="grid gap-6 lg:grid-cols-2">
        <Reveal>
          <div className="card h-full p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="icon-tile h-10 w-10 rounded-xl"><QrCode className="h-5 w-5" /></span>
                <div><h3 className="font-display text-[16px] font-bold text-primary">QR check-in</h3><p className="text-xs text-muted">Open a QR code. Students scan it to check in.</p></div>
              </div>
              <button onClick={generateQr} disabled={qrLoading} className="btn btn-primary btn-sm">{qrLoading ? "Generating…" : (qrUrl ? "Refresh QR" : "Open QR")}</button>
            </div>
            <div className="mt-5 flex flex-col items-center gap-3">
              {qrUrl ? (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={qrUrl} alt="Attendance QR code" className="h-56 w-56 rounded-2xl border border-border bg-white p-2 shadow-lg" />
                  <p className="text-center text-xs text-muted">Valid until {qrExpires ? new Date(qrExpires).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "—"}. Students must be signed in.</p>
                </>
              ) : (
                <div className="flex h-56 w-56 items-center justify-center rounded-2xl border border-dashed border-border bg-bg/40 text-center text-xs text-muted">{qrError || "Click Open QR to generate a code."}</div>
              )}
              {qrError && <p className="text-xs text-[#a83a3a]">{qrError}</p>}
            </div>
          </div>
        </Reveal>

        <Reveal delay={0.08}>
          <div className="card h-full p-5 sm:p-6">
            <div className="mb-3 flex items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-[16px] font-bold text-primary">Absent today</h3>
                <p className="text-xs text-muted">Students who have not checked in yet.</p>
              </div>
              <span className="rounded-full bg-[#c94747]/12 px-3 py-1 text-xs font-bold text-[#a83a3a]">{roster?.absentCount ?? 0}</span>
            </div>
            <div className="max-h-72 space-y-1 overflow-y-auto">
              {(roster?.absent || []).length === 0 ? (
                <p className="py-8 text-center text-sm text-muted">Everyone has checked in.</p>
              ) : (roster.absent).map((a: any) => (
                <div key={a.student.id} className="flex items-center gap-3 rounded-xl px-2.5 py-2 transition hover:bg-light-blue/50">
                  {a.student.avatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={a.student.avatarUrl} alt="" className="h-9 w-9 rounded-xl object-cover" />
                  ) : (
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#c94747]/20 to-[#e3a94f]/20 font-display text-xs font-extrabold text-[#a83a3a]">{a.student.name?.split(" ").map((w: string) => w[0]).slice(0, 2).join("").toUpperCase()}</span>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-primary">{a.student.name}</p>
                    <p className="truncate text-xs text-muted">{a.student.email}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </Reveal>
      </div>
    </div>
  );
}
