import { cn } from "@/lib/utils/cn";
const colors: Record<string, string> = {
  active: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300",
  present: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300",
  published: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300",
  completed: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300",
  paid: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300",
  approved: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300",
  accepted: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300",
  enrolled: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300",
  verified: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300",
  pending: "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
  pending_verification: "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
  invited: "bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300",
  late: "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
  leave: "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
  half_day: "bg-teal-100 text-teal-700 dark:bg-teal-500/15 dark:text-teal-300",
  holiday: "bg-gray-100 text-gray-600 dark:bg-gray-500/15 dark:text-gray-300",
  planned: "bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300",
  draft: "bg-gray-100 text-gray-600 dark:bg-gray-500/15 dark:text-gray-300",
  closed: "bg-gray-100 text-gray-600 dark:bg-gray-500/15 dark:text-gray-300",
  suspended: "bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300",
  deactivated: "bg-gray-200 text-gray-700 dark:bg-gray-500/20 dark:text-gray-300",
  rejected: "bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300",
  absent: "bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300",
  excused: "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
  hr: "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
  staff: "bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300",
  mentor: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300",
  student: "bg-teal-100 text-teal-700 dark:bg-teal-500/15 dark:text-teal-300",
};
export function Badge({ children, status, className }: { children: React.ReactNode; status?: string; className?: string }) {
  const c = status ? colors[status] || "bg-light-blue text-royal" : "bg-light-blue text-royal";
  return <span className={cn("badge", c, className)}>{children}</span>;
}
