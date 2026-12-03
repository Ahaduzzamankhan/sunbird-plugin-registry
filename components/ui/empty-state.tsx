import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: LucideIcon;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-4 rounded-lg border border-outline-variant bg-surface-1 px-6 py-16 text-center">
      <span className="grid size-10 place-items-center rounded-full border border-outline-variant text-on-surface-variant">
        <Icon aria-hidden="true" strokeWidth={1.75} className="size-4.5" />
      </span>
      <div className="space-y-1.5">
        <p className="text-sm font-medium text-on-surface">{title}</p>
        {description ? (
          <p className="mx-auto max-w-sm text-[13px] leading-relaxed text-on-surface-variant">
            {description}
          </p>
        ) : null}
      </div>
      {action}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden="true" className={`animate-pulse rounded-sm bg-surface-2 ${className ?? ""}`} />;
}

export function ErrorState({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="rounded-lg border border-error/25 bg-error-container/45 px-6 py-10 text-center">
      <p className="text-sm font-medium text-on-surface">{title}</p>
      {description ? (
        <p className="mx-auto mt-1.5 max-w-lg text-[13px] leading-relaxed text-on-surface-variant">{description}</p>
      ) : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}
