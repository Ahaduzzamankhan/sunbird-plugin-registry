"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { cn } from "@/lib/utils";

export function CopyButton({
  value,
  label = "Copy",
  absolutePath,
  className,
}: {
  value?: string;
  label?: string;
  absolutePath?: string;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    const text = absolutePath ? new URL(absolutePath, window.location.origin).toString() : (value ?? "");
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  return (
    <button
      type="button"
      onClick={copy}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-sm px-2 py-1 text-xs font-medium text-on-surface-variant transition-colors hover:bg-surface-2 hover:text-on-surface",
        className,
      )}
      aria-live="polite"
    >
      {copied ? <Check aria-hidden="true" className="size-3.5 text-success" /> : <Copy aria-hidden="true" className="size-3.5" />}
      {copied ? "Copied" : label}
    </button>
  );
}
