"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const LINKS = [
  { href: "/plugins", label: "Plugins" },
  { href: "/submit", label: "Submit" },
  { href: "/docs/api", label: "API" },
];

export function SiteNav() {
  const pathname = usePathname();

  return (
    <nav aria-label="Main" className="flex items-center gap-6">
      {LINKS.map((link) => {
        const active = pathname === link.href || pathname.startsWith(`${link.href}/`);
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "text-[13px] transition-colors",
              active
                ? "font-medium text-on-surface"
                : "text-on-surface-variant hover:text-on-surface",
            )}
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}
