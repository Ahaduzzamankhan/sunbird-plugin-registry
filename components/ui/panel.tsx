import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function Panel({
  children,
  className,
  as: Component = "div",
}: {
  children: ReactNode;
  className?: string;
  as?: "div" | "section" | "article" | "aside";
}) {
  return (
    <Component className={cn("rounded-lg border border-outline-variant bg-surface-1", className)}>
      {children}
    </Component>
  );
}

export function PanelHeader({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-outline-variant px-5 py-4">
      <div className="space-y-1">
        <h2 className="text-[13px] font-medium tracking-tight text-on-surface">{title}</h2>
        {description ? <p className="text-xs text-on-surface-variant">{description}</p> : null}
      </div>
      {action}
    </div>
  );
}

export function SectionHeader({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="space-y-1.5">
        <h2 className="text-xl font-medium tracking-tight text-on-surface sm:text-2xl">{title}</h2>
        {description ? (
          <p className="max-w-xl text-sm leading-relaxed text-on-surface-variant">{description}</p>
        ) : null}
      </div>
      {action}
    </div>
  );
}
