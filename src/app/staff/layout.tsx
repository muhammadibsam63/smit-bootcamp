import { DashboardLayout } from "@/components/DashboardLayout";
import { Home, Users, ClipboardList, Bell, Settings, LifeBuoy, CalendarCheck } from "lucide-react";

const nav = [
  { label: "Overview", href: "/staff", icon: <Home className="h-4 w-4" />, group: "Workspace" },
  { label: "Applications", href: "/staff/applications", icon: <ClipboardList className="h-4 w-4" />, group: "Workspace" },
  { label: "Students", href: "/staff/students", icon: <Users className="h-4 w-4" />, group: "Workspace" },
  { label: "Attendance", href: "/staff/attendance", icon: <CalendarCheck className="h-4 w-4" />, group: "Workspace" },
  { label: "Support", href: "/staff/support", icon: <LifeBuoy className="h-4 w-4" />, group: "Communication" },
  { label: "Announcements", href: "/staff/announcements", icon: <Bell className="h-4 w-4" />, group: "Communication" },
  { label: "Settings", href: "/staff/settings", icon: <Settings className="h-4 w-4" />, group: "Account" },
];

export default function Layout({ children }: { children: React.ReactNode }) {
  return <DashboardLayout title="Staff Workspace" role="staff" nav={nav}>{children}</DashboardLayout>;
}
