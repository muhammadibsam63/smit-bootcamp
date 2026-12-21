import type { Metadata } from "next";
import { DashboardLayout } from "@/components/DashboardLayout";
import {
  Home, Users, UserPlus, GraduationCap, UserRound, BookOpen, ClipboardList, CalendarCheck, FileText,
  Award, Briefcase, Package, DollarSign, Bell, Shield, BarChart3, Settings, Layers, CalendarDays,
  Mail, Lock, MessageSquare, UserCog,
} from "@/components/icons";

const nav = [
  // Workspace
  { label: "Overview", href: "/hr", icon: <Home className="h-4 w-4" />, group: "Workspace" },
  // People
  { label: "Users & Roles", href: "/hr/users", icon: <Users className="h-4 w-4" />, group: "People" },
  { label: "Staff Management", href: "/hr/staff", icon: <UserPlus className="h-4 w-4" />, group: "People" },
  { label: "Mentor Management", href: "/hr/mentor", icon: <GraduationCap className="h-4 w-4" />, group: "People" },
  { label: "Student Management", href: "/hr/student", icon: <UserRound className="h-4 w-4" />, group: "People" },
  // Academics
  { label: "Bootcamps", href: "/hr/bootcamps", icon: <BookOpen className="h-4 w-4" />, group: "Academics" },
  { label: "Batches", href: "/hr/batches", icon: <Layers className="h-4 w-4" />, group: "Academics" },
  { label: "Applications", href: "/hr/applications", icon: <ClipboardList className="h-4 w-4" />, group: "Academics" },
  { label: "Attendance", href: "/hr/attendance", icon: <CalendarCheck className="h-4 w-4" />, group: "Academics" },
  { label: "Assignments", href: "/hr/assignments", icon: <FileText className="h-4 w-4" />, group: "Academics" },
  { label: "Quizzes", href: "/hr/quizzes", icon: <ClipboardList className="h-4 w-4" />, group: "Academics" },
  { label: "Certificates", href: "/hr/certificates", icon: <Award className="h-4 w-4" />, group: "Academics" },
  { label: "Projects", href: "/hr/projects", icon: <Briefcase className="h-4 w-4" />, group: "Academics" },
  // Finance & Operations
  { label: "Stipends", href: "/hr/stipends", icon: <DollarSign className="h-4 w-4" />, group: "Finance & Operations" },
  { label: "Inventory", href: "/hr/inventory", icon: <Package className="h-4 w-4" />, group: "Finance & Operations" },
  // Communication
  { label: "Announcements", href: "/hr/announcements", icon: <Bell className="h-4 w-4" />, group: "Communication" },
  { label: "Notifications", href: "/notifications", icon: <Bell className="h-4 w-4" />, group: "Communication" },
  { label: "Messages", href: "/hr/support", icon: <MessageSquare className="h-4 w-4" />, group: "Communication" },
  { label: "Events", href: "/hr/events", icon: <CalendarDays className="h-4 w-4" />, group: "Communication" },
  { label: "CMS", href: "/hr/cms", icon: <Mail className="h-4 w-4" />, group: "Communication" },
  // System
  { label: "Analytics", href: "/hr/reports", icon: <BarChart3 className="h-4 w-4" />, group: "System" },
  { label: "Audit Logs", href: "/hr/audit", icon: <Shield className="h-4 w-4" />, group: "System" },
  { label: "Security Center", href: "/hr/security", icon: <Lock className="h-4 w-4" />, group: "System" },
  { label: "Settings", href: "/hr/settings", icon: <Settings className="h-4 w-4" />, group: "System" },
  { label: "Profile Management", href: "/hr/profile", icon: <UserCog className="h-4 w-4" />, group: "System" },
];

export const metadata: Metadata = { title: { default: "HR Dashboard", template: "%s · SMIT BOOTCAMP" } };

export default function Layout({ children }: { children: React.ReactNode }) {
  return <DashboardLayout title="HR Command Center" role="hr" nav={nav}>{children}</DashboardLayout>;
}
