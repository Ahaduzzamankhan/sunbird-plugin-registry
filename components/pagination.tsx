import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { buttonClasses } from "./ui/button";
import { cn } from "@/lib/utils";

export function Pagination({
  page,
  totalPages,
  buildHref,
  className,
}: {
  page: number;
  totalPages: number;
  buildHref: (page: number) => string;
  className?: string;
}) {
  if (totalPages <= 1) return null;

  const hasPrevious = page > 1;
  const hasNext = page < totalPages;

  return (
    <nav aria-label="Pagination" className={cn("mt-8 flex items-center justify-between gap-3", className)}>
      {hasPrevious ? (
        <Link href={buildHref(page - 1)} rel="prev" className={buttonClasses("outlined", "sm")}>
          <ChevronLeft aria-hidden="true" className="size-4" />
          Previous
        </Link>
      ) : (
        <span aria-hidden="true" />
      )}

      <p className="text-xs text-on-surface-variant">
        Page {page} of {totalPages}
      </p>

      {hasNext ? (
        <Link href={buildHref(page + 1)} rel="next" className={buttonClasses("outlined", "sm")}>
          Next
          <ChevronRight aria-hidden="true" className="size-4" />
        </Link>
      ) : (
        <span aria-hidden="true" />
      )}
    </nav>
  );
}
