"use client";

import { useEffect } from "react";
import { RotateCcw, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-4 py-16 text-center">
      <span className="grid size-11 place-items-center rounded-full bg-error-container text-on-error-container">
        <TriangleAlert aria-hidden="true" className="size-5" />
      </span>
      <div className="space-y-1">
        <h1 className="text-xl font-semibold">Something went wrong</h1>
        <p className="text-sm text-on-surface-variant">
          The page could not be rendered. This is usually temporary.
        </p>
        {error.digest ? (
          <p className="text-xs text-on-surface-variant">
            Reference <code>{error.digest}</code>
          </p>
        ) : null}
      </div>
      <Button onClick={reset} size="sm">
        <RotateCcw aria-hidden="true" className="size-4" />
        Try again
      </Button>
    </div>
  );
}
