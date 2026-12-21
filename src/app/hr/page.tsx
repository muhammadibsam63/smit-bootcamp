"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Award, BookOpen, Briefcase, ClipboardList, Clock3, FileText, GraduationCap,
  Layers, UserCheck, UserX, Users,
} from "@/components/icons";
import { ResourceError } from "@/components/ui/ResourceError";
import { Reveal, StaggerGroup, StaggerItem } from "@/components/motion/Reveal";
import { Hero } from "@/components/hr-overview/Hero";
import { AttendanceSection, type RangeKey } from "@/components/hr-overview/AttendanceSection";
import {
  AcademicSection, ActivityAttentionSection, CommandPanel, PeopleSection,
  SpotlightSection, SystemSection,
} from "@/components/hr-overview/Sections";
import {
  hasNum, num, SectionHeader, StatCard, type IconType, type OverviewData,
} from "@/components/hr-overview/shared";

const KPI_DEFS: Array<{
  key: keyof NonNullable<OverviewData["kpis"]>;
  label: string; caption: string; icon: IconType; href: string;
  accent: "emerald" | "gold" | "danger" | "mint";
}> = [
  { key: "totalStudents", label: "Total Students", caption: "All student accounts", icon: Users, href: "/hr/users", accent: "emerald" },
  { key: "activeStudents", label: "Active Students", caption: "Learning right now", icon: UserCheck, href: "/hr/users", accent: "emerald" },
  { key: "totalStaff", label: "Staff Members", caption: "Running the platform", icon: Briefcase, href: "/hr/users", accent: "mint" },
  { key: "totalMentors", label: "Mentors", caption: "Guiding students", icon: GraduationCap, href: "/hr/users", accent: "gold" },
  { key: "presentToday", label: "Present Today", caption: "Checked in today", icon: UserCheck, href: "/hr/attendance", accent: "emerald" },
  { key: "absentToday", label: "Absent Today", caption: "Not checked in yet", icon: UserX, href: "/hr/attendance", accent: "danger" },
  { key: "lateToday", label: "Late Today", caption: "Arrived after start time", icon: Clock3, href: "/hr/attendance", accent: "gold" },
  { key: "pendingApplications", label: "Pending Applications", caption: "Waiting for review", icon: ClipboardList, href: "/hr/applications", accent: "gold" },
  { key: "activeBootcamps", label: "Active Bootcamps", caption: "Programs running", icon: BookOpen, href: "/hr/bootcamps", accent: "emerald" },
  { key: "activeBatches", label: "Active Batches", caption: "Cohorts in session", icon: Layers, href: "/hr/batches", accent: "mint" },
  { key: "assignmentsPublished", label: "Assignments Published", caption: "Shared with students", icon: FileText, href: "/hr/assignments", accent: "mint" },
  { key: "certificatesIssued", label: "Certificates Issued", caption: "Completions awarded", icon: Award, href: "/hr/certificates", accent: "gold" },
];

function OverviewSkeleton() {
  return (
    <div className="space-y-6 sm:space-y-8" role="status" aria-label="Loading HR overview">
      <div className="skeleton h-64 rounded-3xl sm:h-72" />
      <div>
        <div className="skeleton mb-4 h-8 w-64 max-w-full" />
        <div className="grid grid-cols-2 gap-3.5 sm:gap-4 lg:grid-cols-4">
          {Array.from({ length: 12 }).map((_, i) => <div key={i} className="skeleton h-36 rounded-3xl" />)}
        </div>
      </div>
      <div className="skeleton h-96 rounded-3xl" />
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="skeleton h-72 rounded-3xl" />
        <div className="skeleton h-72 rounded-3xl" />
      </div>
      <span className="sr-only">Loading your command center…</span>
    </div>
  );
}

export default function HrOverview() {
  const [data, setData] = useState<OverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [range, setRange] = useState<RangeKey>("today");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const abortRef = useRef<AbortController | null>(null);
  const hasDataRef = useRef(false);

  const load = useCallback(async (r: RangeKey, f: string, t: string) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    if (hasDataRef.current) setRefreshing(true);
    try {
      const params = new URLSearchParams({ range: r });
      if (r === "custom") { params.set("from", f); params.set("to", t); }
      const res = await fetch(`/api/hr/overview?${params.toString()}`, {
        credentials: "include",
        signal: controller.signal,
        headers: { Accept: "application/json" },
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json || json.success === false) {
        throw new Error(
          (json && typeof json.error === "string" && json.error) ||
          `Could not load the HR overview (HTTP ${res.status}).`,
        );
      }
      const payload = (json.data ?? json) as OverviewData;
      if (!payload || typeof payload !== "object") throw new Error("The overview response was empty.");
      setData(payload);
      hasDataRef.current = true;
      setError("");
    } catch (e) {
      if (controller.signal.aborted) return;
      setError(e instanceof Error ? e.message : "Could not load the HR overview.");
    } finally {
      if (!controller.signal.aborted) { setLoading(false); setRefreshing(false); }
    }
  }, []);

  useEffect(() => {
    if (range === "custom" && (!from || !to)) return; // wait for both dates
    void load(range, from, to); // eslint-disable-line react-hooks/set-state-in-effect -- data fetch syncs UI with the API
  }, [range, from, to, reloadKey, load]);

  useEffect(() => () => abortRef.current?.abort(), []);

  const retry = useCallback(() => {
    setError("");
    if (!hasDataRef.current) setLoading(true);
    setReloadKey((k) => k + 1);
  }, []);

  if (loading && !data) return <OverviewSkeleton />;
  if (!data) {
    return (
      <div className="space-y-6">
        <ResourceError error={error || "Overview data is unavailable right now."} onRetry={retry} />
      </div>
    );
  }

  const kpis = data.kpis ?? {};

  return (
    <div className="min-w-0 space-y-8 sm:space-y-10">
      {error && <ResourceError error={`Could not refresh: ${error} Showing the last loaded data.`} onRetry={retry} />}

      {/* 1 · Welcome hero */}
      <Reveal y={18}><Hero data={data} /></Reveal>

      {/* 2 · KPI snapshot */}
      <section aria-label="Your platform at a glance">
        <SectionHeader
          eyebrow="Overview"
          title="Your Platform at a Glance"
          subtitle="A live snapshot of your bootcamp ecosystem."
        />
        <StaggerGroup className="grid grid-cols-2 gap-3.5 sm:gap-4 lg:grid-cols-4" stagger={0.045}>
          {KPI_DEFS.map((k) => (
            <StaggerItem key={k.key} className="h-full">
              <StatCard
                label={k.label}
                value={hasNum(kpis[k.key]) ? num(kpis[k.key]) : null}
                caption={k.caption}
                icon={k.icon}
                href={k.href}
                accent={k.accent}
              />
            </StaggerItem>
          ))}
        </StaggerGroup>
      </section>

      {/* 3 · Attendance intelligence */}
      <AttendanceSection
        attendance={data.attendance}
        range={range}
        onRange={setRange}
        from={from}
        to={to}
        onFrom={setFrom}
        onTo={setTo}
        refreshing={refreshing}
      />

      {/* 4 · People & community */}
      <PeopleSection people={data.people} />

      {/* 5 · Academic performance */}
      <AcademicSection academic={data.academic} />

      {/* 6 · Bootcamp spotlight */}
      <SpotlightSection academic={data.academic} />

      {/* 7 · What's happening + 8 · Needs your attention */}
      <ActivityAttentionSection activity={data.activity} attention={data.attention} />

      {/* 9 · Quick action command panel */}
      <CommandPanel />

      {/* 10 · System health & security */}
      <SystemSection system={data.system} generatedAt={data.generatedAt} />
    </div>
  );
}
