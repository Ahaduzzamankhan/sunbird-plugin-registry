import { AlertTriangle, CheckCircle2, XCircle } from "lucide-react";
import type { ValidationCheck } from "@/lib/types";

const ICONS = {
  pass: { Icon: CheckCircle2, className: "text-success" },
  warn: { Icon: AlertTriangle, className: "text-warning" },
  fail: { Icon: XCircle, className: "text-error" },
} as const;

export function ValidationList({ checks }: { checks: ValidationCheck[] }) {
  if (checks.length === 0) {
    return <p className="text-sm text-on-surface-variant">No checks were recorded.</p>;
  }

  return (
    <ul className="divide-y divide-outline-variant">
      {checks.map((check) => {
        const { Icon, className } = ICONS[check.status];
        return (
          <li key={check.id} className="flex gap-3 py-2.5 first:pt-0 last:pb-0">
            <Icon aria-hidden="true" className={`mt-0.5 size-4 shrink-0 ${className}`} />
            <div className="min-w-0 space-y-0.5">
              <p className="text-sm text-on-surface">{check.label}</p>
              {check.detail ? <p className="text-xs break-words text-on-surface-variant">{check.detail}</p> : null}
            </div>
            <span className="sr-only">{check.status}</span>
          </li>
        );
      })}
    </ul>
  );
}
