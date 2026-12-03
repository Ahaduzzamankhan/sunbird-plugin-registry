import Link from "next/link";
import { GITHUB_REPO_URL } from "@/lib/constants";

export function SiteFooter() {
  return (
    <footer className="mt-24 border-t border-outline-variant">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-5 py-10 text-[13px] text-on-surface-variant sm:flex-row sm:items-center sm:justify-between sm:px-8 lg:px-10">
        <p>Official Sunbird plugin registry. Not affiliated with Discord.</p>
        <nav aria-label="Footer" className="flex flex-wrap items-center gap-x-6 gap-y-2">
          <Link href="/plugins" className="transition-colors hover:text-on-surface">
            Plugins
          </Link>
          <Link href="/docs/api" className="transition-colors hover:text-on-surface">
            API
          </Link>
          <Link href="/submit" className="transition-colors hover:text-on-surface">
            Submit
          </Link>
          <a
            href={GITHUB_REPO_URL}
            target="_blank"
            rel="noreferrer noopener"
            className="transition-colors hover:text-on-surface"
          >
            GitHub
          </a>
        </nav>
      </div>
    </footer>
  );
}
