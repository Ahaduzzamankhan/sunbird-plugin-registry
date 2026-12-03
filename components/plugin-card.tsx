import Link from "next/link";
import { ArrowUpRight, Download, Star } from "lucide-react";
import type { PluginRecord } from "@/lib/types";
import { formatCompact, formatDate } from "@/lib/utils";
import { buttonClasses } from "./ui/button";

export function PluginCard({ plugin }: { plugin: PluginRecord }) {
  return (
    <article className="group flex flex-col overflow-hidden rounded-lg border border-outline-variant bg-surface-1 transition-colors hover:border-outline">
      {plugin.screenshotUrl ? (
        <div className="aspect-16/9 overflow-hidden border-b border-outline-variant bg-surface-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={plugin.screenshotUrl}
            alt=""
            loading="lazy"
            referrerPolicy="no-referrer"
            className="size-full object-cover transition-opacity group-hover:opacity-95"
          />
        </div>
      ) : null}

      <div className="flex flex-1 flex-col gap-3 p-5">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h3 className="flex items-center gap-1.5 truncate text-[15px] font-medium">
              <Link
                href={`/plugins/${plugin.id}`}
                className="truncate underline-offset-4 hover:underline"
              >
                {plugin.name}
              </Link>
              {plugin.featured ? (
                <Star
                  aria-label="Featured"
                  className="size-3 shrink-0 fill-warning/30 text-warning"
                />
              ) : null}
            </h3>
            <p className="mt-0.5 truncate text-[13px] text-on-surface-variant">
              by{" "}
              <a
                href={`https://github.com/${plugin.authorUsername}`}
                target="_blank"
                rel="noreferrer noopener"
                className="hover:text-on-surface"
              >
                {plugin.authorUsername}
              </a>
            </p>
          </div>
          <span className="shrink-0 pt-0.5 font-mono text-[11px] text-on-surface-variant">
            v{plugin.version}
          </span>
        </div>

        <p className="line-clamp-2 text-sm leading-relaxed text-on-surface-variant">
          {plugin.description}
        </p>

        <div className="mt-auto flex items-center justify-between gap-3 border-t border-outline-variant pt-3">
          <div className="flex min-w-0 items-center gap-3 font-mono text-[11px] text-on-surface-variant">
            <span className="inline-flex items-center gap-1.5" title="Recorded installs">
              <Download aria-hidden="true" className="size-3" />
              {formatCompact(plugin.downloads)}
            </span>
            <span className="truncate" title="Last update">
              {formatDate(plugin.updatedAt)}
            </span>
          </div>
          <a
            href={`/api/v1/plugins/${plugin.id}/download?source=web`}
            className={buttonClasses("text", "sm", "-mr-2")}
            aria-label={`Install ${plugin.name}`}
          >
            Install
            <ArrowUpRight aria-hidden="true" className="size-3.5" />
          </a>
        </div>
      </div>
    </article>
  );
}

export function PluginGrid({ plugins }: { plugins: PluginRecord[] }) {
  return (
    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {plugins.map((plugin) => (
        <PluginCard key={plugin.id} plugin={plugin} />
      ))}
    </div>
  );
}
