import type { Metadata } from "next";
import { PackageSearch, SearchX } from "lucide-react";
import { CatalogControls } from "@/components/catalog-controls";
import { Pagination } from "@/components/pagination";
import { PluginGrid } from "@/components/plugin-card";
import { SetupNotice } from "@/components/setup-notice";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PLUGINS_PAGE_SIZE, isSortOption, type SortOption } from "@/lib/constants";
import { isAdminConfigured } from "@/lib/firebase/admin";
import { listPublishedPlugins, type PluginListResult } from "@/lib/plugins/repository";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Plugins",
  description: "Browse every plugin published in the official Sunbird registry.",
};

interface PageProps {
  searchParams: Promise<{ q?: string; sort?: string; page?: string }>;
}

export default async function PluginsPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const query = (params.q ?? "").slice(0, 100);
  const sort: SortOption = isSortOption(params.sort) ? params.sort : "trending";
  const page = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);

  const configured = isAdminConfigured();
  let result: PluginListResult = { items: [], total: 0, page, limit: PLUGINS_PAGE_SIZE, hasMore: false };
  let error: string | null = null;

  if (configured) {
    try {
      result = await listPublishedPlugins({ q: query, sort, page, limit: PLUGINS_PAGE_SIZE });
    } catch (loadError) {
      error = (loadError as Error).message;
    }
  }

  const totalPages = Math.max(1, Math.ceil(result.total / result.limit));
  const buildHref = (nextPage: number) => {
    const next = new URLSearchParams();
    if (query) next.set("q", query);
    if (sort !== "trending") next.set("sort", sort);
    if (nextPage > 1) next.set("page", String(nextPage));
    const qs = next.toString();
    return qs ? `/plugins?${qs}` : "/plugins";
  };

  return (
    <div className="space-y-6">
      <header className="space-y-2 border-b border-outline-variant pb-6">
        <h1 className="text-3xl font-medium tracking-tight sm:text-4xl">Plugins</h1>
        <p className="max-w-2xl text-[15px] text-on-surface-variant">
          Published plugins, served from the commit a maintainer reviewed.
        </p>
      </header>

      <CatalogControls initialQuery={query} initialSort={sort} total={result.total} />

      {!configured ? <SetupNotice /> : null}

      {error ? (
        <div className="rounded-lg border border-error/25 bg-error-container/45 p-5 text-sm">
          <p className="font-medium">The catalog could not be loaded.</p>
          <p className="mt-1 text-on-surface-variant">{error}</p>
        </div>
      ) : null}

      {configured && !error && result.items.length === 0 ? (
        query ? (
          <EmptyState
            icon={SearchX}
            title={`No plugins match “${query}”`}
            description="Search matches whole words in a plugin's name, description and author."
            action={
              <ButtonLink href="/plugins" variant="outlined" size="sm">
                Clear search
              </ButtonLink>
            }
          />
        ) : (
          <EmptyState
            icon={PackageSearch}
            title="No plugins published yet"
            description="When a maintainer approves a submission, the plugin appears here."
            action={
              <ButtonLink href="/submit" variant="outlined" size="sm">
                Submit a plugin
              </ButtonLink>
            }
          />
        )
      ) : null}

      {result.items.length > 0 ? (
        <>
          <PluginGrid plugins={result.items} />
          <Pagination page={result.page} totalPages={totalPages} buildHref={buildHref} />
        </>
      ) : null}
    </div>
  );
}
