import { cn } from "@/lib/utils/cn";
import { Loader2 } from "@/components/icons";
import { ButtonHTMLAttributes } from "react";
export function Button({ className, children, loading, variant = "primary", ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { loading?: boolean; variant?: "primary" | "secondary" | "danger" | "ghost" }) {
  const variants: Record<string, string> = { primary: "bg-royal text-white hover:bg-blue-700", secondary: "bg-transparent text-primary border border-border hover:bg-light-blue", danger: "bg-danger text-white hover:opacity-90", ghost: "bg-transparent text-primary hover:bg-light-blue" };
  return (
    <button className={cn("inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition disabled:opacity-50 disabled:cursor-not-allowed", variants[variant], className)} disabled={loading || props.disabled} {...props}>
      {loading && <Loader2 className="h-4 w-4 animate-spin" />}{children}
    </button>
  );
}