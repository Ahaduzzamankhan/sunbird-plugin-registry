import { AlertTriangle, CheckCircle2, Info, XCircle } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

const TONES = {
  info: {
    icon: Info,
    className: "border-outline-variant bg-surface-2 text-on-surface",
    iconClassName: "text-on-surface-variant",
  },
  success: {
    icon: CheckCircle2,
    className: "border-outline-variant bg-surface-2 text-on-surface",
    iconClassName: "text-success",
  },
  warning: {
    icon: AlertTriangle,
    className: "border-outline-variant bg-surface-2 text-on-surface",
    iconClassName: "text-warning",
  },
  error: {
    icon: XCircle,
    className: "border-error/25 bg-error-container/45 text-on-surface",
    iconClassName: "text-error",
  },
} as const;

export function Alert({
  tone = "info",
  title,
  children,
  className,
}: {
  tone?: keyof typeof TONES;
  title?: string;
  children?: ReactNode;
  className?: string;
}) {
  const config = TONES[tone];
  const Icon = config.icon;
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn("flex gap-3 rounded-lg border px-4 py-3.5 text-sm", config.className, className)}
    >
      <Icon aria-hidden="true" className={cn("mt-0.5 size-4 shrink-0", config.iconClassName)} />
      <div className="min-w-0 space-y-1">
        {title ? <p className="text-[13px] font-medium text-on-surface">{title}</p> : null}
        {children ? (
          <div className="text-[13px] leading-relaxed text-on-surface-variant [&_a]:text-on-surface [&_a]:underline [&_code]:text-on-surface">
            {children}
          </div>
        ) : null}
      </div>
    </div>
  );
}
