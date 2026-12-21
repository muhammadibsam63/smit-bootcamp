import type { Metadata } from "next";
import { DashboardLayout } from "@/components/DashboardLayout";
import { Home, QrCode, History, ClipboardList, Users, Bell, LifeBuoy, UserRound } from "@/components/icons";

// Only existing routes. "Assigned Work" is the applications queue staff work on;
// "Profile" is the account settings page; "Help" is the support desk.
const nav = [
  { label: "Overview", href: "/staff", icon: <Home className="h-4 w-4" />, group: "Workspace" },
  { label: "Scan Attendance QR", href: "/staff/attendance#scan-qr", icon: <QrCode className="h-4 w-4" />, group: "Workspace" },
  { label: "Attendance History", href: "/staff/attendance#attendance-history", icon: <History className="h-4 w-4" />, group: "Workspace" },
  { label: "Assigned Work", href: "/staff/applications", icon: <ClipboardList className="h-4 w-4" />, group: "Workspace" },
  { label: "Students", href: "/staff/students", icon: <Users className="h-4 w-4" />, group: "Workspace" },
  { label: "Announcements", href: "/staff/announcements", icon: <Bell className="h-4 w-4" />, group: "Communication" },
  { label: "Help", href: "/staff/support", icon: <LifeBuoy className="h-4 w-4" />, group: "Communication" },
  { label: "Profile", href: "/staff/settings", icon: <UserRound className="h-4 w-4" />, group: "Account" },
];

export const metadata: Metadata = { title: { default: "Staff Dashboard", template: "%s · SMIT BOOTCAMP" } };

export default function Layout({ children }: { children: React.ReactNode }) {
  return <DashboardLayout title="Staff Workspace" role="staff" nav={nav}>{children}</DashboardLayout>;
}
