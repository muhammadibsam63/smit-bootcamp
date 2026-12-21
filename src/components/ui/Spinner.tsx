import { Loader2, Inbox } from "@/components/icons";
export function Spinner({ className }: { className?: string }) { return <div className="flex w-full items-center justify-center py-8"><Loader2 className={`h-6 w-6 animate-spin text-royal ${className || ""}`} /></div>; }
export function EmptyState({ title, description }: { title: string; description?: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-12 text-center">
      <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-light-blue text-royal"><Inbox className="h-6 w-6" /></span>
      <p className="text-base font-semibold text-primary">{title}</p>
      {description && <p className="mt-1 max-w-sm text-sm text-muted">{description}</p>}
    </div>
  );
}
