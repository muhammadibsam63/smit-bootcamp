import { DashboardLayout } from "@/components/DashboardLayout";
import { Home, BookOpen, Users, CalendarCheck, ClipboardList, Bell, Settings, Layers, FileCheck2, GraduationCap, FolderKanban, CalendarDays, BarChart3 } from "lucide-react";

const nav = [
  { label: "Overview", href: "/mentor", icon: <Home className="h-4 w-4" />, group: "Studio" },
  { label: "Bootcamps", href: "/mentor/bootcamps", icon: <BookOpen className="h-4 w-4" />, group: "Studio" },
  { label: "Batches", href: "/mentor/batches", icon: <Layers className="h-4 w-4" />, group: "Studio" },
  { label: "Students", href: "/mentor/students", icon: <Users className="h-4 w-4" />, group: "Studio" },
  { label: "Attendance", href: "/mentor/attendance", icon: <CalendarCheck className="h-4 w-4" />, group: "Teaching" },
  { label: "Assignments", href: "/mentor/assignments", icon: <ClipboardList className="h-4 w-4" />, group: "Teaching" },
  { label: "Submissions", href: "/mentor/submissions", icon: <FileCheck2 className="h-4 w-4" />, group: "Teaching" },
  { label: "Quizzes", href: "/mentor/quizzes", icon: <GraduationCap className="h-4 w-4" />, group: "Teaching" },
  { label: "Results", href: "/mentor/results", icon: <BarChart3 className="h-4 w-4" />, group: "Teaching" },
  { label: "Projects", href: "/mentor/projects", icon: <FolderKanban className="h-4 w-4" />, group: "Teaching" },
  { label: "Timetable", href: "/mentor/timetable", icon: <CalendarDays className="h-4 w-4" />, group: "Teaching" },
  { label: "Announcements", href: "/mentor/announcements", icon: <Bell className="h-4 w-4" />, group: "Account" },
  { label: "Settings", href: "/mentor/settings", icon: <Settings className="h-4 w-4" />, group: "Account" },
];

export default function Layout({ children }: { children: React.ReactNode }) {
  return <DashboardLayout title="Mentor Studio" role="mentor" nav={nav}>{children}</DashboardLayout>;
}
