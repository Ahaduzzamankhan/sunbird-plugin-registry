import Link from "next/link";
import { Compass } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-4 py-16 text-center">
      <span className="grid size-11 place-items-center rounded-full bg-surface-2 text-on-surface-variant">
        <Compass aria-hidden="true" className="size-5" />
      </span>
      <div className="space-y-1">
        <h1 className="text-xl font-semibold">Page not found</h1>
        <p className="text-sm text-on-surface-variant">
          This plugin may have been suspended, or the link is wrong.
        </p>
      </div>
      <div className="flex gap-2">
        <ButtonLink href="/plugins" size="sm">
          Browse plugins
        </ButtonLink>
        <Link href="/" className="self-center text-sm text-primary hover:underline">
          Home
        </Link>
      </div>
    </div>
  );
}
