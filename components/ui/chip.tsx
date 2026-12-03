import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function Chip({
  children,
  className,
  tone = "neutral",
}: {
  children: ReactNode;
  className?: string;
  tone?: "neutral" | "primary" | "success";
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[11px] leading-5 whitespace-nowrap",
        tone === "neutral" && "border-outline-variant text-on-surface-variant",
        tone === "primary" && "border-transparent bg-primary text-on-primary",
        tone === "success" && "border-transparent bg-success-container text-on-success-container",
        className,
      )}
    >
      {children}
    </span>
  );
}
