"use client";
import { UsersCommandCenter } from "@/components/UsersCommandCenter";

/** People › Mentor Management: the Users & Roles directory, pre-filtered to the Mentor role. */
export default function MentorManagementPage() {
  return <UsersCommandCenter initialRole="mentor" />;
}
