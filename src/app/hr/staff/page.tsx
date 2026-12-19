"use client";
import { UsersCommandCenter } from "@/components/UsersCommandCenter";

/** People › Staff Management: the Users & Roles directory, pre-filtered to the Staff role. */
export default function StaffManagementPage() {
  return <UsersCommandCenter initialRole="staff" />;
}
