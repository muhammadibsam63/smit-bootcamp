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
  invited: "bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300",
  late: "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
  leave: "bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300",
  half_day: "bg-teal-100 text-teal-700 dark:bg-teal-500/15 dark:text-teal-300",
  holiday: "bg-slate-100 text-slate-600 dark:bg-slate-500/15 dark:text-slate-300",
  planned: "bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300",
  draft: "bg-slate-100 text-slate-600 dark:bg-slate-500/15 dark:text-slate-300",
  closed: "bg-slate-100 text-slate-600 dark:bg-slate-500/15 dark:text-slate-300",
  suspended: "bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300",
  deactivated: "bg-slate-200 text-slate-700 dark:bg-slate-500/20 dark:text-slate-300",
  rejected: "bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300",
  absent: "bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300",
  excused: "bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300",
  hr: "bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300",
  staff: "bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300",
  mentor: "bg-indigo-100 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300",
  student: "bg-cyan-100 text-cyan-700 dark:bg-cyan-500/15 dark:text-cyan-300",
};
export function Badge({ children, status, className }: { children: React.ReactNode; status?: string; className?: string }) {
  const c = status ? colors[status] || "bg-light-blue text-royal" : "bg-light-blue text-royal";
  return <span className={cn("badge", c, className)}>{children}</span>;
}
