/**
 * Thin GitHub REST client. Every request is built from a fixed api.github.com
 * base URL; no user-supplied host is ever fetched.
 */

const GITHUB_API = "https://api.github.com";
const USER_AGENT = "sunbird-plugin-registry";
const DEFAULT_TIMEOUT_MS = 10_000;

export type GitHubErrorCode =
  | "not_found"
  | "rate_limited"
  | "unauthorized"
  | "forbidden"
  | "invalid_request"
  | "too_large"
  | "upstream"
  | "network"
  | "app_configuration";

export class GitHubError extends Error {
  readonly code: GitHubErrorCode;
  readonly status: number;
  readonly resetAt: Date | null;

  constructor(code: GitHubErrorCode, message: string, status = 502, resetAt: Date | null = null) {
    super(message);
    this.name = "GitHubError";
    this.code = code;
    this.status = status;
    this.resetAt = resetAt;
  }
}

export interface GitHubRequestOptions {
  token?: string | null;
  method?: string;
  body?: unknown;
  accept?: string;
  timeoutMs?: number;
}

function rateLimitReset(response: Response): Date | null {
  const header = response.headers.get("x-ratelimit-reset");
  if (!header) return null;
  const seconds = Number(header);
  return Number.isFinite(seconds) ? new Date(seconds * 1000) : null;
}

export async function githubRequest<T>(path: string, options: GitHubRequestOptions = {}): Promise<T> {
  if (!path.startsWith("/")) {
    throw new GitHubError("invalid_request", "GitHub request paths must be relative.");
  }

  const url = `${GITHUB_API}${path}`;
  const headers: Record<string, string> = {
    Accept: options.accept ?? "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": USER_AGENT,
  };
  if (options.token) headers.Authorization = `Bearer ${options.token}`;
  if (options.body !== undefined) headers["Content-Type"] = "application/json";

  let response: Response;
  try {
    response = await fetch(url, {
      method: options.method ?? "GET",
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      cache: "no-store",
      signal: AbortSignal.timeout(options.timeoutMs ?? DEFAULT_TIMEOUT_MS),
    });
  } catch (error) {
    throw new GitHubError("network", `Could not reach GitHub: ${(error as Error).message}`);
  }

  if (response.ok) {
    if (response.status === 204) return undefined as T;
    return (await response.json()) as T;
  }

  const remaining = response.headers.get("x-ratelimit-remaining");
  const resetAt = rateLimitReset(response);

  if (response.status === 404) {
    throw new GitHubError("not_found", "GitHub could not find that resource.", 404);
  }
  if (response.status === 401) {
    throw new GitHubError("unauthorized", "GitHub rejected the credentials.", 401);
  }
  if ((response.status === 403 || response.status === 429) && remaining === "0") {
    throw new GitHubError(
      "rate_limited",
      "GitHub API rate limit reached.",
      429,
      resetAt,
    );
  }
  if (response.status === 403) {
    throw new GitHubError("forbidden", "GitHub refused the request.", 403, resetAt);
  }
  if (response.status === 422) {
    throw new GitHubError("invalid_request", "GitHub rejected the request payload.", 422);
  }
  if (response.status >= 500) {
    throw new GitHubError("upstream", "GitHub is unavailable right now.", 502);
  }
  throw new GitHubError("upstream", `GitHub returned ${response.status}.`, 502);
}

const ALLOWED_RAW_HOSTS = new Set(["raw.githubusercontent.com", "gist.githubusercontent.com"]);

/**
 * Read a raw file with a hard byte cap. Used only for artifacts that exceed
 * the Contents API limit; the URL is always constructed by the registry.
 */
export async function fetchRawFile(url: string, maxBytes: number): Promise<string> {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new GitHubError("invalid_request", "Invalid artifact URL.");
  }
  if (parsed.protocol !== "https:" || !ALLOWED_RAW_HOSTS.has(parsed.hostname)) {
    throw new GitHubError("invalid_request", "Artifact URL is not an allowed GitHub host.");
  }

  let response: Response;
  try {
    response = await fetch(parsed.toString(), {
      headers: { "User-Agent": USER_AGENT, Accept: "text/plain" },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(DEFAULT_TIMEOUT_MS),
    });
  } catch (error) {
    throw new GitHubError("network", `Could not download the artifact: ${(error as Error).message}`);
  }

  if (!response.ok) {
    if (response.status === 404) throw new GitHubError("not_found", "Artifact file not found at that commit.", 404);
    throw new GitHubError("upstream", `GitHub returned ${response.status} for the artifact.`);
  }

  const declared = Number(response.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > maxBytes) {
    throw new GitHubError("too_large", `Artifact is larger than ${maxBytes} bytes.`, 413);
  }

  if (!response.body) {
    throw new GitHubError("upstream", "Empty artifact response.");
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw new GitHubError("too_large", `Artifact is larger than ${maxBytes} bytes.`, 413);
    }
    chunks.push(value);
  }

  const buffer = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    buffer.set(chunk, offset);
    offset += chunk.byteLength;
  }

  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buffer);
  } catch {
    throw new GitHubError("invalid_request", "Artifact is not valid UTF-8 text.", 422);
  }
}
