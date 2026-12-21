import type { Metadata } from "next";
import { DashboardLayout } from "@/components/DashboardLayout";
import { Home, CalendarCheck, QrCode, FolderKanban, ClipboardList, LifeBuoy, UserRound } from "@/components/icons";

// Personal QR model: the student only shows their QR; only HR scans it.
const nav = [
  { label: "Home", href: "/student", icon: <Home className="h-4 w-4" /> },
  { label: "Attendance", href: "/student/attendance", icon: <CalendarCheck className="h-4 w-4" /> },
  { label: "My Attendance QR", href: "/student/attendance#my-qr", icon: <QrCode className="h-4 w-4" /> },
  { label: "Projects", href: "/student/projects", icon: <FolderKanban className="h-4 w-4" /> },
  { label: "Assignments", href: "/student/assignments", icon: <ClipboardList className="h-4 w-4" /> },
  { label: "Help", href: "/student/help", icon: <LifeBuoy className="h-4 w-4" /> },
  { label: "Profile", href: "/student/profile", icon: <UserRound className="h-4 w-4" /> },
];

export const metadata: Metadata = { title: { default: "Student Dashboard", template: "%s · SMIT BOOTCAMP" } };

export default function Layout({ children }: { children: React.ReactNode }) {
  return <DashboardLayout title="Student Portal" role="student" nav={nav}>{children}</DashboardLayout>;
}
