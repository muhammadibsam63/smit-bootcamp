import { cn } from "@/lib/utils/cn";
import { ReactNode } from "react";
export function Card({ children, className }: { children: ReactNode; className?: string }) { return <div className={cn("card p-5", className)}>{children}</div>; }
export function CardHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div><h3 className="text-base font-bold text-primary">{title}</h3>{subtitle && <p className="mt-0.5 text-sm text-muted">{subtitle}</p>}</div>{action}</div>;
}
