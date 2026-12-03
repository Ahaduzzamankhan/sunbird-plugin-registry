import { cn } from "@/lib/utils";

const STATUS = {
  published: {
    label: "Published",
    dot: "bg-success",
  },
  approved: {
    label: "Approved",
    dot: "bg-success",
  },
  pending: {
    label: "Pending review",
    dot: "bg-warning",
  },
  changes_requested: {
    label: "Changes requested",
    dot: "bg-secondary",
  },
  rejected: {
    label: "Rejected",
    dot: "bg-error",
  },
  suspended: {
    label: "Suspended",
    dot: "bg-outline",
  },
} as const;

export type StatusKey = keyof typeof STATUS;

export function StatusBadge({ status, className }: { status: StatusKey | string; className?: string }) {
  const config = STATUS[status as StatusKey] ?? {
    label: status,
    dot: "bg-outline",
  };

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border border-outline-variant px-2.5 py-0.5 text-[11px] font-medium whitespace-nowrap text-on-surface-variant",
        className,
      )}
    >
      <span aria-hidden="true" className={cn("size-1.5 rounded-full", config.dot)} />
      {config.label}
    </span>
  );
}
