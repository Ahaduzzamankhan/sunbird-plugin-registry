import { Download } from "lucide-react";
import type { PluginRecord } from "@/lib/types";
import { formatBytes, shortSha } from "@/lib/utils";
import { buttonClasses } from "./ui/button";
import { CopyButton } from "./copy-button";
import { Panel, PanelHeader } from "./ui/panel";

function MetaRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2">
      <dt className="text-xs text-on-surface-variant">{label}</dt>
      <dd className="min-w-0 text-right text-xs break-words text-on-surface">{children}</dd>
    </div>
  );
}

export function InstallPanel({ plugin }: { plugin: PluginRecord }) {
  const path = `/api/v1/plugins/${plugin.id}/download`;

  return (
    <Panel>
      <PanelHeader title="Install" />
      <div className="space-y-4 p-4 sm:p-5">
        <p className="text-sm text-on-surface-variant">
          In Sunbird, open <span className="font-medium text-on-surface">Settings → Sunbird</span> and
          install from a URL.
        </p>

        <div className="flex items-center gap-2 rounded-sm bg-surface-2 px-2.5 py-2">
          <code className="min-w-0 flex-1 truncate text-xs text-on-surface">{path}</code>
          <CopyButton absolutePath={path} label="Copy" />
        </div>

        <a
          href={`${path}?source=web`}
          className={buttonClasses("filled", "md", "w-full")}
          rel="nofollow"
        >
          <Download aria-hidden="true" className="size-4" />
          Download plugin.js
        </a>

        <dl className="divide-y divide-outline-variant border-t border-outline-variant pt-1">
          <MetaRow label="Version">{plugin.version}</MetaRow>
          <MetaRow label="Entry">
            <code className="text-[11px]">{plugin.entry}</code>
          </MetaRow>
          <MetaRow label="Commit">
            <code className="text-[11px]">{shortSha(plugin.commitSha, 10)}</code>
          </MetaRow>
          <MetaRow label="Size">{formatBytes(plugin.sizeBytes)}</MetaRow>
          <MetaRow label="SHA-256">
            <span className="block max-w-56">
              <code className="text-[10px] break-all">
                {plugin.checksum.replace(/^sha256:/, "")}
              </code>
              <CopyButton value={plugin.checksum.replace(/^sha256:/, "")} label="Copy checksum" className="mt-1 px-0" />
            </span>
          </MetaRow>
        </dl>

        <p className="text-[11px] leading-relaxed text-on-surface-variant">
          The file is served from GitHub at the reviewed commit. If the repository changes, this
          install URL keeps serving the approved version until a new version is approved.
        </p>
      </div>
    </Panel>
  );
}
