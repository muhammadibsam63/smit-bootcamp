import { DashboardLayout } from "@/components/DashboardLayout";
import { Home, ClipboardList, FolderKanban, LifeBuoy, UserRound } from "lucide-react";

// The Student Portal keeps exactly five main navigation items.
const nav = [
  { label: "Home", href: "/student", icon: <Home className="h-4 w-4" /> },
  { label: "Assignments", href: "/student/assignments", icon: <ClipboardList className="h-4 w-4" /> },
  { label: "Projects", href: "/student/projects", icon: <FolderKanban className="h-4 w-4" /> },
  { label: "Help", href: "/student/help", icon: <LifeBuoy className="h-4 w-4" /> },
  { label: "Profile", href: "/student/profile", icon: <UserRound className="h-4 w-4" /> },
];

export default function Layout({ children }: { children: React.ReactNode }) {
  return <DashboardLayout title="Student Portal" role="student" nav={nav}>{children}</DashboardLayout>;
}
