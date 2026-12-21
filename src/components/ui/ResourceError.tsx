"use client";
import { AlertCircle, RefreshCw } from "@/components/icons";

export function ResourceError({ error, onRetry }: { error?: string; onRetry?: () => void }) {
  if (!error) return null;
  return (
    <div role="alert" className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-[#c94747]/25 bg-[#c94747]/8 px-4 py-3 text-sm text-[#8c3434]">
      <AlertCircle className="h-4 w-4 shrink-0" />
      <span className="min-w-0 flex-1">{error}</span>
      {onRetry && (
        <button onClick={onRetry} className="inline-flex items-center gap-1.5 rounded-lg bg-white/70 px-2.5 py-1 text-xs font-bold text-[#8c3434] transition hover:bg-white">
          <RefreshCw className="h-3.5 w-3.5" /> Retry
        </button>
      )}
    </div>
  );
}
