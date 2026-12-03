import Link from "next/link";
import { Bird } from "lucide-react";
import type { SessionUser } from "@/lib/types";
import { AuthButtons } from "./auth-buttons";
import { SiteNav } from "./site-nav";
import { ThemeToggle } from "./theme-toggle";

export function SiteHeader({ user }: { user: SessionUser | null }) {
  return (
    <header className="sticky top-0 z-40 border-b border-outline-variant bg-background">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center gap-8 px-5 sm:px-8 lg:px-10">
        <Link href="/" className="flex shrink-0 items-center gap-2.5 text-on-surface">
          <Bird aria-hidden="true" strokeWidth={1.75} className="size-5" />
          <span className="text-[15px] font-semibold tracking-tight">Sunbird</span>
          <span className="hidden text-[13px] text-on-surface-variant md:inline">Plugin Registry</span>
        </Link>

        <div className="hidden md:block">
          <SiteNav />
        </div>

        <div className="ml-auto flex items-center gap-2">
          <ThemeToggle />
          <AuthButtons user={user} />
        </div>
      </div>

      <div className="border-t border-outline-variant px-5 py-1.5 md:hidden">
        <SiteNav />
      </div>
    </header>
  );
}
