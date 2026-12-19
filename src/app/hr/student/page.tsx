"use client";
import { UsersCommandCenter } from "@/components/UsersCommandCenter";

/** People › Student Management: the Users & Roles directory, pre-filtered to the Student role. */
export default function StudentManagementPage() {
  return <UsersCommandCenter initialRole="student" />;
}
