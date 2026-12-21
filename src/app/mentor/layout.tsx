import type { Metadata } from "next";
import { DashboardLayout } from "@/components/DashboardLayout";
import {
  Home, QrCode, History, BookOpen, Users, FolderKanban, ClipboardList,
  Layers, FileCheck2, GraduationCap, CalendarDays, BarChart3, Bell, UserRound,
} from "@/components/icons";

// Only existing routes (there is no mentor help/support page yet).
const nav = [
  { label: "Overview", href: "/mentor", icon: <Home className="h-4 w-4" />, group: "Studio" },
  { label: "Scan Attendance QR", href: "/mentor/attendance#scan-qr", icon: <QrCode className="h-4 w-4" />, group: "Studio" },
  { label: "Attendance History", href: "/mentor/attendance#attendance-history", icon: <History className="h-4 w-4" />, group: "Studio" },
  { label: "Assigned Bootcamps", href: "/mentor/bootcamps", icon: <BookOpen className="h-4 w-4" />, group: "Studio" },
  { label: "Assigned Students", href: "/mentor/students", icon: <Users className="h-4 w-4" />, group: "Studio" },
  { label: "Batches", href: "/mentor/batches", icon: <Layers className="h-4 w-4" />, group: "Studio" },
  { label: "Projects", href: "/mentor/projects", icon: <FolderKanban className="h-4 w-4" />, group: "Teaching" },
  { label: "Assignments", href: "/mentor/assignments", icon: <ClipboardList className="h-4 w-4" />, group: "Teaching" },
  { label: "Submissions", href: "/mentor/submissions", icon: <FileCheck2 className="h-4 w-4" />, group: "Teaching" },
  { label: "Quizzes", href: "/mentor/quizzes", icon: <GraduationCap className="h-4 w-4" />, group: "Teaching" },
  { label: "Results", href: "/mentor/results", icon: <BarChart3 className="h-4 w-4" />, group: "Teaching" },
  { label: "Timetable", href: "/mentor/timetable", icon: <CalendarDays className="h-4 w-4" />, group: "Teaching" },
  { label: "Announcements", href: "/mentor/announcements", icon: <Bell className="h-4 w-4" />, group: "Account" },
  { label: "Profile", href: "/mentor/settings", icon: <UserRound className="h-4 w-4" />, group: "Account" },
];

export const metadata: Metadata = { title: { default: "Mentor Dashboard", template: "%s · SMIT BOOTCAMP" } };

export default function Layout({ children }: { children: React.ReactNode }) {
  return <DashboardLayout title="Mentor Studio" role="mentor" nav={nav}>{children}</DashboardLayout>;
}
