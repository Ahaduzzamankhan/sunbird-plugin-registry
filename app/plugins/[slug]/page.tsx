import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink, Star } from "lucide-react";
import { InstallPanel } from "@/components/install-panel";
import { SetupNotice } from "@/components/setup-notice";
import { Chip } from "@/components/ui/chip";
import { Panel, PanelHeader } from "@/components/ui/panel";
import { formatBytes, formatDate, formatDateTime, formatCount, shortSha } from "@/lib/utils";
import { isAdminConfigured } from "@/lib/firebase/admin";
import { downloadStats, getPlugin } from "@/lib/plugins/repository";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  try {
    const plugin = await getPlugin(slug);
    if (plugin && plugin.status === "published") {
      return { title: plugin.name, description: plugin.description };
    }
  } catch {
    // Metadata falls back to the default title.
  }
  return { title: "Plugin" };
}

function DetailRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2.5">
      <dt className="text-xs text-on-surface-variant">{label}</dt>
      <dd className="min-w-0 text-right text-xs break-words text-on-surface">{children}</dd>
    </div>
  );
}

export default async function PluginPage({ params }: PageProps) {
  const { slug } = await params;

  if (!isAdminConfigured()) {
    return (
      <div className="space-y-6">
        <h1 className="text-3xl font-medium tracking-tight">Plugin</h1>
        <SetupNotice />
      </div>
    );
  }

  let plugin;
  try {
    plugin = await getPlugin(slug);
  } catch (error) {
    return (
      <div className="space-y-4">
        <h1 className="text-3xl font-medium tracking-tight">Plugin</h1>
        <div className="rounded-lg border border-error/25 bg-error-container/45 p-5 text-sm">
          <p className="font-medium">The plugin could not be loaded.</p>
          <p className="mt-1 text-on-surface-variant">{(error as Error).message}</p>
        </div>
      </div>
    );
  }

  if (!plugin || plugin.status !== "published") notFound();

  const stats = downloadStats(plugin);
  const commitUrl =
    plugin.source === "gist"
      ? `${plugin.repository}/${plugin.commitSha}`
      : `${plugin.repository}/commit/${plugin.commitSha}`;

  return (
    <article className="space-y-8">
      <div>
        <Link
          href="/plugins"
          className="inline-flex items-center gap-1.5 text-xs text-on-surface-variant hover:text-on-surface"
        >
          <ArrowLeft aria-hidden="true" className="size-3.5" />
          All plugins
        </Link>
      </div>

      <header className="space-y-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-3xl font-medium tracking-tight sm:text-4xl">{plugin.name}</h1>
          <Chip>v{plugin.version}</Chip>
          {plugin.featured ? (
            <Chip tone="primary">
              <Star aria-hidden="true" className="size-3 fill-warning/30 text-warning" />
              Featured
            </Chip>
          ) : null}
        </div>

        <p className="max-w-3xl text-on-surface-variant">{plugin.description}</p>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-on-surface-variant">
          <span className="flex items-center gap-2">
            {plugin.authorAvatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={plugin.authorAvatarUrl}
                alt=""
                width={20}
                height={20}
                referrerPolicy="no-referrer"
                className="size-5 rounded-full border border-outline-variant"
              />
            ) : null}
            <a
              href={`https://github.com/${plugin.authorUsername}`}
              target="_blank"
              rel="noreferrer noopener"
              className="hover:text-on-surface"
            >
              {plugin.authorUsername}
            </a>
          </span>
          <a
            href={plugin.repository}
            target="_blank"
            rel="noreferrer noopener"
            className="inline-flex items-center gap-1 hover:text-on-surface"
          >
            {plugin.source === "gist" ? "Gist" : "Repository"}
            <ExternalLink aria-hidden="true" className="size-3" />
          </a>
          <span>Updated {formatDate(plugin.updatedAt)}</span>
          <span>{formatCount(plugin.downloads)} installs</span>
        </div>
      </header>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
        <div className="space-y-6">
          {plugin.screenshotUrl ? (
            <div className="overflow-hidden rounded-lg border border-outline-variant bg-surface-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={plugin.screenshotUrl}
                alt={`${plugin.name} screenshot`}
                referrerPolicy="no-referrer"
                className="max-h-96 w-full object-cover"
              />
            </div>
          ) : null}

          <Panel>
            <PanelHeader title="Details" />
            <dl className="divide-y divide-outline-variant px-4 sm:px-5">
              <DetailRow label="Version">{plugin.version}</DetailRow>
              <DetailRow label="Permissions">
                {plugin.permissions.length > 0 ? (
                  <span className="flex flex-wrap justify-end gap-1">
                    {plugin.permissions.map((permission) => (
                      <Chip key={permission}>{permission}</Chip>
                    ))}
                  </span>
                ) : (
                  "None declared"
                )}
              </DetailRow>
              {plugin.manifest?.minSunbird ? (
                <DetailRow label="Minimum Sunbird">{plugin.manifest.minSunbird}</DetailRow>
              ) : null}
              <DetailRow label="Artifact">
                <code className="text-[11px]">{plugin.entry}</code>
              </DetailRow>
              <DetailRow label="Size">{formatBytes(plugin.sizeBytes)}</DetailRow>
              <DetailRow label="Published">{formatDate(plugin.publishedAt)}</DetailRow>
              <DetailRow label="Approved by">{plugin.approvedByUsername ?? "—"}</DetailRow>
            </dl>
          </Panel>

          <Panel>
            <PanelHeader
              title="Verification"
              description="Published artifacts are pinned to the commit below."
            />
            <dl className="divide-y divide-outline-variant px-4 sm:px-5">
              <DetailRow label="Commit">
                <a
                  href={commitUrl}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="inline-flex items-center gap-1 text-primary hover:underline"
                >
                  <code className="text-[11px]">{shortSha(plugin.commitSha, 12)}</code>
                  <ExternalLink aria-hidden="true" className="size-3" />
                </a>
              </DetailRow>
              <DetailRow label="SHA-256">
                <code className="block max-w-full text-[10px] break-all">
                  {plugin.checksum.replace(/^sha256:/, "")}
                </code>
              </DetailRow>
              <DetailRow label="Default branch">{plugin.defaultBranch}</DetailRow>
              <DetailRow label="Reviewed">{formatDateTime(plugin.approvedAt)}</DetailRow>
            </dl>
          </Panel>
        </div>

        <div className="space-y-6 lg:sticky lg:top-24">
          <InstallPanel plugin={plugin} />

          <Panel>
            <PanelHeader title="Installs" description="Recorded by this registry." />
            <dl className="divide-y divide-outline-variant px-4 sm:px-5">
              <DetailRow label="Total">{formatCount(stats.total)}</DetailRow>
              <DetailRow label="Last 7 days">{formatCount(stats.last7Days)}</DetailRow>
              <DetailRow label="Last 30 days">{formatCount(stats.last30Days)}</DetailRow>
            </dl>
          </Panel>
        </div>
      </div>
    </article>
  );
}
