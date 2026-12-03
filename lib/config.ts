/**
 * Server-side configuration. Never import this module from a client component. Values come from environment variables only;
 * nothing here is safe to import from a client component.
 */

function csv(value: string | undefined): string[] {
  return (value ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
}

function numericId(value: string): string | null {
  return /^\d{1,20}$/.test(value) ? value : null;
}

/** Immutable GitHub account IDs allowed to review submissions. */
export const MAINTAINER_GITHUB_IDS: string[] = csv(process.env.MAINTAINER_GITHUB_IDS)
  .map(numericId)
  .filter((id): id is string => id !== null);

export const MAX_ARTIFACT_BYTES = 2 * 1024 * 1024;
export const TRENDING_PERIOD_DAYS = 7;
export const DAILY_RETENTION_DAYS = 14;

/** A developer may keep at most this many submissions awaiting review. */
export const MAX_PENDING_SUBMISSIONS = 5;

export const APP_ORIGIN = (process.env.APP_ORIGIN ?? "").replace(/\/+$/, "");

export const API_ALLOWED_ORIGINS = csv(process.env.API_ALLOWED_ORIGINS);

export const IP_HASH_SALT =
  process.env.IP_HASH_SALT && process.env.IP_HASH_SALT.length >= 16
    ? process.env.IP_HASH_SALT
    : "sunbird-registry-unsalted-development-value";

/** True when MAINTAINER_GITHUB_IDS is usable. Fails closed: no IDs, no admins. */
export const MAINTAINERS_CONFIGURED = MAINTAINER_GITHUB_IDS.length > 0;

export function isMaintainerGithubId(githubId: string | null | undefined): boolean {
  if (!githubId) return false;
  return MAINTAINER_GITHUB_IDS.includes(githubId);
}

export const GITHUB_APP_ID = process.env.GITHUB_APP_ID ?? "";
export const GITHUB_APP_SLUG = process.env.GITHUB_APP_SLUG ?? "";

/**
 * OAuth client for the same GitHub App, used by the first-party sign-in handler.
 * The client ID is public; the secret never leaves the server.
 */
export const GITHUB_CLIENT_ID = process.env.GITHUB_CLIENT_ID ?? "";
export const GITHUB_CLIENT_SECRET = process.env.GITHUB_CLIENT_SECRET ?? "";
/** Signs the short-lived OAuth state cookie. At least 32 random characters. */
export const AUTH_STATE_SECRET = process.env.AUTH_STATE_SECRET ?? "";
export const GITHUB_APP_PRIVATE_KEY = (process.env.GITHUB_APP_PRIVATE_KEY ?? "").replace(/\\n/g, "\n");
/** Optional token used only when the app is not installed on a public repository. */
export const GITHUB_FALLBACK_TOKEN = process.env.GITHUB_TOKEN ?? "";

export const GITHUB_APP_CONFIGURED = Boolean(GITHUB_APP_ID && GITHUB_APP_PRIVATE_KEY);

export const FIREBASE_PROJECT_ID =
  process.env.FIREBASE_PROJECT_ID ?? process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? "";
export const FIREBASE_CLIENT_EMAIL = process.env.FIREBASE_CLIENT_EMAIL ?? "";
export const FIREBASE_PRIVATE_KEY = (process.env.FIREBASE_PRIVATE_KEY ?? "").replace(/\\n/g, "\n");
export const FIREBASE_SERVICE_ACCOUNT_JSON = process.env.FIREBASE_SERVICE_ACCOUNT_JSON ?? "";

export function getApiBaseUrl(fallbackOrigin: string): string {
  return APP_ORIGIN || fallbackOrigin;
}
