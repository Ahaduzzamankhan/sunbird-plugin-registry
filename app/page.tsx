import Link from "next/link";
import { ArrowRight, Package } from "lucide-react";
import { PluginGrid } from "@/components/plugin-card";
import { SetupNotice } from "@/components/setup-notice";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { SectionHeader } from "@/components/ui/panel";
import { TRENDING_PERIOD_DAYS } from "@/lib/constants";
import { isAdminConfigured } from "@/lib/firebase/admin";
import { getFeaturedPlugins, listPublishedPlugins, listTrendingPlugins } from "@/lib/plugins/repository";
import type { PluginRecord } from "@/lib/types";

export const dynamic = "force-dynamic";

interface HomeData {
  featured: PluginRecord[];
  trending: PluginRecord[];
  recent: PluginRecord[];
  total: number;
  error: string | null;
}

async function loadHome(): Promise<HomeData> {
  if (!isAdminConfigured()) {
    return { featured: [], trending: [], recent: [], total: 0, error: null };
  }
  try {
    const [featured, trending, recent] = await Promise.all([
      getFeaturedPlugins(3),
      listTrendingPlugins(3),
      listPublishedPlugins({ sort: "recent", page: 1, limit: 6 }),
    ]);
    return { featured, trending, recent: recent.items, total: recent.total, error: null };
  } catch (error) {
    return {
      featured: [],
      trending: [],
      recent: [],
      total: 0,
      error: (error as Error).message,
    };
  }
}

const STEPS = [
  {
    title: "Submit a repository",
    body: "Sign in with GitHub and link the repository that contains your compiled plugin.",
  },
  {
    title: "The registry inspects it",
    body: "The default branch is pinned to a commit, the artifact under dist/ is checksummed, and nothing is executed.",
  },
  {
    title: "A maintainer decides",
    body: "Any one of the Sunbird maintainers can approve, request changes or reject the submission.",
  },
];

export default async function HomePage() {
  const data = await loadHome();
  const configured = isAdminConfigured();
  const hasPlugins = data.total > 0;

  return (
    <div className="space-y-16 sm:space-y-20">
      <section className="border-b border-outline-variant pb-14 sm:pb-20">
        <p className="eyebrow">Official registry</p>
        <h1 className="mt-5 max-w-4xl text-[2.5rem] leading-[1.03] font-medium tracking-[-0.035em] sm:text-6xl">
          Plugins for Sunbird, reviewed before they ship.
        </h1>
        <p className="mt-6 max-w-2xl text-base leading-relaxed text-on-surface-variant sm:text-lg">
          Every plugin is a prebuilt JavaScript file served from its GitHub commit. A Sunbird
          maintainer inspects the artifact before it appears here.
        </p>
        <div className="mt-8 flex flex-wrap items-center gap-2">
          <ButtonLink href="/plugins">
            Browse plugins
            <ArrowRight aria-hidden="true" className="size-4" />
          </ButtonLink>
          <Link
            href="/submit"
            className="inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-sm font-medium text-on-surface transition-colors hover:bg-surface-2"
          >
            Submit a plugin
          </Link>
        </div>
      </section>

      {!configured ? <SetupNotice /> : null}

      {data.error ? (
        <div className="rounded-lg border border-error/25 bg-error-container/45 px-5 py-4 text-sm">
          <p className="font-medium">The catalog could not be loaded.</p>
          <p className="mt-1 text-on-surface-variant">{data.error}</p>
        </div>
      ) : null}

      {configured && !data.error && !hasPlugins ? (
        <EmptyState
          icon={Package}
          title="No plugins published yet"
          description="Approved plugins appear here. Developers can submit a repository for review at any time."
          action={
            <ButtonLink href="/submit" variant="outlined" size="sm">
              Submit a plugin
            </ButtonLink>
          }
        />
      ) : null}

      {data.featured.length > 0 ? (
        <section>
          <SectionHeader
            title="Featured"
            description="Selected by the maintainers."
            action={
              <Link
                href="/plugins"
                className="text-[13px] text-on-surface-variant transition-colors hover:text-on-surface"
              >
                All plugins
              </Link>
            }
          />
          <PluginGrid plugins={data.featured} />
        </section>
      ) : null}

      {data.trending.length > 0 ? (
        <section>
          <SectionHeader
            title="Trending this week"
            description={`Ranked by recorded installs over the last ${TRENDING_PERIOD_DAYS} days.`}
            action={
              <Link
                href="/plugins?sort=trending"
                className="text-[13px] text-on-surface-variant transition-colors hover:text-on-surface"
              >
                View ranking
              </Link>
            }
          />
          <PluginGrid plugins={data.trending} />
        </section>
      ) : null}

      {data.recent.length > 0 ? (
        <section>
          <SectionHeader
            title="Recently added"
            action={
              <Link
                href="/plugins?sort=recent"
                className="text-[13px] text-on-surface-variant transition-colors hover:text-on-surface"
              >
                View all
              </Link>
            }
          />
          <PluginGrid plugins={data.recent} />
        </section>
      ) : null}

      <section className="border-t border-outline-variant pt-12 sm:pt-14">
        <h2 className="text-xl font-medium tracking-tight sm:text-2xl">How publishing works</h2>
        <ol className="mt-8 grid gap-8 sm:grid-cols-3">
          {STEPS.map((step, index) => (
            <li key={step.title} className="border-t border-outline-variant pt-4">
              <span className="font-mono text-[11px] text-on-surface-variant">
                0{index + 1}
              </span>
              <p className="mt-3 text-sm font-medium">{step.title}</p>
              <p className="mt-1.5 text-sm leading-relaxed text-on-surface-variant">{step.body}</p>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
