import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { PluginAdminActions } from "@/components/admin/plugin-admin-actions";
import { MaintainerOnly } from "@/components/maintainer-only";
import { SignInGate } from "@/components/sign-in-gate";
import { SetupNotice } from "@/components/setup-notice";
import { Alert } from "@/components/ui/alert";
import { Panel, PanelHeader } from "@/components/ui/panel";
import { StatusBadge } from "@/components/ui/status-badge";
import { getSessionUser } from "@/lib/auth/session";
import { isAdminConfigured } from "@/lib/firebase/admin";
import { commitUrl } from "@/lib/plugins/links";
import {
  downloadStats,
  getPlugin,
  listApprovalsForPlugin,
  listAuditForTarget,
  listRecentDownloads,
} from "@/lib/plugins/repository";
import { downloadSeries } from "@/lib/plugins/stats";
import { formatBytes, formatCount, formatDateTime, shortSha } from "@/lib/utils";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Manage plugin" };

interface PageProps {
  params: Promise<{ slug: string }>;
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2.5">
      <dt className="text-xs text-on-surface-variant">{label}</dt>
      <dd className="min-w-0 text-right text-xs break-words text-on-surface">{children}</dd>
    </div>
  );
}

export default async function AdminPluginPage({ params }: PageProps) {
  const { slug } = await params;

  const user = await getSessionUser();
  if (!user) {
    return (
      <SignInGate
        next={`/admin/plugins/${slug}`}
        title="Maintainer sign-in"
        description="Managing plugins requires an authorized GitHub account."
      />
    );
  }
  if (!user.isMaintainer) return <MaintainerOnly user={user} />;

  if (!isAdminConfigured()) {
    return (
      <div className="space-y-4">
        <h1 className="text-3xl font-medium tracking-tight">Manage plugin</h1>
        <SetupNotice />
      </div>
    );
  }

  let plugin;
  try {
    plugin = await getPlugin(slug);
  } catch (error) {
    return (
      <Alert tone="error" title="The plugin could not be loaded">
        {(error as Error).message}
      </Alert>
    );
  }

  if (!plugin) notFound();

  const [approvals, audit, downloads] = await Promise.all([
    listApprovalsForPlugin(plugin.id).catch(() => []),
    listAuditForTarget(plugin.id, 25).catch(() => []),
    listRecentDownloads(plugin.id, 20).catch(() => []),
  ]);

  const stats = downloadStats(plugin);
  const series = downloadSeries(plugin.dailyDownloads, 14);
  const max = Math.max(1, ...series.map((day) => day.count));

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/admin?view=published"
          className="inline-flex items-center gap-1.5 text-xs text-on-surface-variant hover:text-on-surface"
        >
          <ArrowLeft aria-hidden="true" className="size-3.5" />
          Published plugins
        </Link>
      </div>

      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-3xl font-medium tracking-tight">{plugin.name}</h1>
            <StatusBadge status={plugin.status} />
            {plugin.featured ? <span className="text-xs text-warning">Featured</span> : null}
          </div>
          <p className="text-sm text-on-surface-variant">
            v{plugin.version} · @{plugin.authorUsername} · {plugin.repository}
          </p>
        </div>
        {plugin.status === "published" ? (
          <Link href={`/plugins/${plugin.id}`} className="text-sm underline underline-offset-4 hover:text-on-surface-variant">
            Open public page
          </Link>
        ) : null}
      </header>

      {plugin.suspensionReason ? (
        <Alert tone="warning" title={`Suspended by @${plugin.suspendedBy ?? "maintainer"}`}>
          {plugin.suspensionReason}
        </Alert>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
        <div className="space-y-6">
          <Panel>
            <PanelHeader title="Record" />
            <dl className="divide-y divide-outline-variant px-4 sm:px-5">
              <Row label="Version">{plugin.version}</Row>
              <Row label="Entry">
                <code className="text-[11px]">{plugin.entry}</code>
              </Row>
              <Row label="Size">{formatBytes(plugin.sizeBytes)}</Row>
              <Row label="Commit">
                <a
                  href={commitUrl(plugin)}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="inline-flex items-center gap-1 text-primary hover:underline"
                >
                  <code className="text-[11px]">{shortSha(plugin.commitSha, 12)}</code>
                  <ExternalLink aria-hidden="true" className="size-3" />
                </a>
              </Row>
              <Row label="SHA-256">
                <code className="block max-w-full text-[10px] break-all">
                  {plugin.checksum.replace(/^sha256:/, "")}
                </code>
              </Row>
              <Row label="Approved by">@{plugin.approvedByUsername ?? "—"}</Row>
              <Row label="Approved">{formatDateTime(plugin.approvedAt)}</Row>
              <Row label="Published">{formatDateTime(plugin.publishedAt)}</Row>
              <Row label="Created">{formatDateTime(plugin.createdAt)}</Row>
            </dl>
          </Panel>

          <Panel>
            <PanelHeader title="Installs" description="Recorded by the registry." />
            <div className="space-y-4 p-4 sm:p-5">
              <div className="grid grid-cols-3 gap-3">
                {[
                  { label: "Total", value: stats.total },
                  { label: "7 days", value: stats.last7Days },
                  { label: "30 days", value: stats.last30Days },
                ].map((entry) => (
                  <div key={entry.label} className="rounded-sm bg-surface-2 px-3 py-2">
                    <p className="text-[11px] text-on-surface-variant">{entry.label}</p>
                    <p className="text-lg font-medium tabular-nums">{formatCount(entry.value)}</p>
                  </div>
                ))}
              </div>

              <div>
                <p className="mb-2 text-xs text-on-surface-variant">Last 14 days</p>
                <div className="flex h-16 items-end gap-1">
                  {series.map((day) => (
                    <div
                      key={day.date}
                      title={`${day.date}: ${day.count}`}
                      className="flex-1 rounded-xs bg-primary/70"
                      style={{ height: `${Math.max(3, Math.round((day.count / max) * 100))}%` }}
                    />
                  ))}
                </div>
              </div>
            </div>
          </Panel>

          <Panel>
            <PanelHeader title="Recent downloads" description="Newest recorded installs." />
            <div className="overflow-x-auto">
              <table className="w-full min-w-[420px] text-left text-xs">
                <thead>
                  <tr className="border-b border-outline-variant text-on-surface-variant">
                    <th scope="col" className="px-4 py-2 font-medium">Time</th>
                    <th scope="col" className="px-4 py-2 font-medium">Version</th>
                    <th scope="col" className="px-4 py-2 font-medium">Source</th>
                    <th scope="col" className="px-4 py-2 font-medium">Commit</th>
                  </tr>
                </thead>
                <tbody>
                  {downloads.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-4 py-4 text-on-surface-variant">
                        No downloads recorded yet.
                      </td>
                    </tr>
                  ) : null}
                  {downloads.map((download) => (
                    <tr key={download.id} className="border-b border-outline-variant last:border-b-0">
                      <td className="px-4 py-2">{formatDateTime(download.createdAt)}</td>
                      <td className="px-4 py-2">{download.version}</td>
                      <td className="px-4 py-2">{download.source}</td>
                      <td className="px-4 py-2">
                        <code>{shortSha(download.commitSha)}</code>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>

          <Panel>
            <PanelHeader title="History" />
            <div className="divide-y divide-outline-variant">
              {approvals.length === 0 && audit.length === 0 ? (
                <p className="p-4 text-sm text-on-surface-variant">No maintainer actions recorded.</p>
              ) : null}
              {approvals.map((approval) => (
                <div key={approval.id} className="flex items-start justify-between gap-3 p-4">
                  <div>
                    <p className="text-sm">{approval.decision.replace("_", " ")}</p>
                    <p className="text-xs text-on-surface-variant">@{approval.reviewerUsername}</p>
                    {approval.reason ? (
                      <p className="mt-1 text-xs text-on-surface-variant">{approval.reason}</p>
                    ) : null}
                  </div>
                  <p className="text-[11px] whitespace-nowrap text-on-surface-variant">
                    {formatDateTime(approval.createdAt)}
                  </p>
                </div>
              ))}
              {audit.map((entry) => (
                <div key={entry.id} className="flex items-start justify-between gap-3 p-4">
                  <p className="text-xs">{entry.summary}</p>
                  <p className="text-[11px] whitespace-nowrap text-on-surface-variant">
                    {formatDateTime(entry.createdAt)}
                  </p>
                </div>
              ))}
            </div>
          </Panel>
        </div>

        <div className="space-y-6 lg:sticky lg:top-24">
          <PluginAdminActions pluginId={plugin.id} status={plugin.status} featured={plugin.featured} />
          <Panel>
            <PanelHeader title="Repository" />
            <div className="space-y-2 p-4 text-xs">
              <a
                href={plugin.repository}
                target="_blank"
                rel="noreferrer noopener"
                className="block break-all text-primary hover:underline"
              >
                {plugin.repository}
              </a>
              <p className="text-on-surface-variant">
                Default branch <code>{plugin.defaultBranch}</code>
              </p>
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}
