import { cn } from "@/lib/utils/cn";

/** SMIT BOOTCAMP logo mark: a emerald rounded tile with an open book and a rising spark. */
export function LogoMark({ className, animated = false }: { className?: string; animated?: boolean }) {
  return (
    <span className={cn("relative inline-flex items-center justify-center overflow-hidden rounded-[0.95rem] bg-gradient-to-br from-[#08745B] via-[#075B49] to-[#0B896B] text-white shadow-lg shadow-[#075B49]/30", className || "h-10 w-10")}>
      <svg viewBox="0 0 40 40" fill="none" className="h-full w-full" aria-hidden="true">
        <path d="M20 12.5c-2.6-1.9-5.9-2.6-9-2.2v16.2c3.1-.4 6.4.4 9 2.3V12.5Z" fill="white" fillOpacity="0.92" />
        <path d="M20 12.5c2.6-1.9 5.9-2.6 9-2.2v16.2c-3.1-.4-6.4.4-9 2.3V12.5Z" fill="white" fillOpacity="0.72" />
        <circle cx="20" cy="8.2" r="2.4" fill="#F5C45E" className={animated ? "animate-pulse" : ""} />
        {animated && (
          <path d="M20 12.5c-2.6-1.9-5.9-2.6-9-2.2v16.2c3.1-.4 6.4.4 9 2.3V12.5Z" stroke="white" strokeWidth="0.8" strokeDasharray="46" strokeDashoffset="46" style={{ animation: "dash 1.1s ease forwards" }} />
        )}
      </svg>
      <span className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-white/0 via-white/25 to-white/0 opacity-60" aria-hidden="true" />
    </span>
  );
}

export function Wordmark({ className, compact = false, light = false }: { className?: string; compact?: boolean; light?: boolean }) {
  return (
    <span className={cn("flex items-center gap-2.5", className)}>
      <LogoMark className={compact ? "h-9 w-9" : "h-10 w-10"} />
      <span className="leading-tight">
        <span className={cn("block font-extrabold tracking-tight", light ? "text-white" : "text-primary", compact ? "text-[15px]" : "text-base")}>
          SMIT <span className={light ? "text-[#F5C45E]" : "gradient-text"}>BOOTCAMP</span>
        </span>
        <span className={cn("block text-[9.5px] font-semibold uppercase tracking-[0.2em]", light ? "text-[#B9E5D5]" : "text-muted", compact && "hidden sm:block")}>Learn · Build · Innovate</span>
      </span>
    </span>
  );
}
