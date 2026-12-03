/**
 * Client-safe constants. No secrets, no server-only environment access.
 */

export const SITE_NAME = "Sunbird Plugin Registry";
export const SITE_TAGLINE = "The official plugin registry for Sunbird.";

export const GITHUB_REPO_URL = "https://github.com/sunbird-tools/sunbird";
export const PLUGIN_API_DOCS_URL = "https://github.com/sunbird-tools/sunbird/blob/main/crates/runtime/phoenix.d.ts";

/** Artifact limits. Mirrored in lib/config.ts for server checks. */
export const MAX_ARTIFACT_BYTES = 2 * 1024 * 1024;

/** Trending is installs over this window, computed from recorded downloads. */
export const TRENDING_PERIOD_DAYS = 7;

/** Hard cap on the number of days kept on each plugin document. */
export const DAILY_RETENTION_DAYS = 14;

export const PLUGINS_PAGE_SIZE = 12;
export const ADMIN_PAGE_SIZE = 20;

export const MAINTAINER_GITHUB_LOGINS = ["amaanq", "mantikafasi", "Ahaduzzamankhan"] as const;

export const SORT_OPTIONS = [
  { value: "trending", label: "Trending" },
  { value: "downloads", label: "Most downloaded" },
  { value: "recent", label: "Recently added" },
  { value: "name", label: "Name" },
] as const;

export type SortOption = (typeof SORT_OPTIONS)[number]["value"];

export function isSortOption(value: string | undefined): value is SortOption {
  return !!value && SORT_OPTIONS.some((option) => option.value === value);
}

export const PLUGIN_STATUSES = ["pending", "published", "rejected", "suspended"] as const;
export const SUBMISSION_STATUSES = ["pending", "changes_requested", "approved", "rejected"] as const;
