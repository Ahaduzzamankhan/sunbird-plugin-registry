/**
 * Repository URL parsing. Only GitHub repositories and public gists are
 * accepted, and every URL is decomposed into validated parts that are later
 * used to build api.github.com paths. Nothing supplied by a user is fetched
 * as-is, which closes the SSRF surface.
 */

export type ParsedRepository =
  | { kind: "repo"; owner: string; name: string; canonicalUrl: string }
  | { kind: "gist"; gistId: string; owner: string | null; canonicalUrl: string };

export type ParseResult =
  | { ok: true; value: ParsedRepository }
  | { ok: false; error: string };

const SEGMENT = /^[A-Za-z0-9_.-]{1,100}$/;
const GIST_ID = /^[A-Za-z0-9]{5,64}$/;

function invalid(error: string): ParseResult {
  return { ok: false, error };
}

export function parseRepositoryUrl(input: string): ParseResult {
  const trimmed = (input ?? "").trim();
  if (!trimmed) return invalid("Enter a GitHub repository or gist URL.");
  if (trimmed.length > 300) return invalid("That URL is too long.");

  const candidate = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;

  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    return invalid("That does not look like a URL.");
  }

  if (url.protocol !== "https:") return invalid("Use an https:// GitHub URL.");
  if (url.username || url.password) return invalid("Remove the credentials from the URL.");
  if (url.port) return invalid("Remove the port from the URL.");
  if (url.search || url.hash) return invalid("Remove the query string or fragment from the URL.");

  const host = url.hostname.toLowerCase();
  const segments = url.pathname.split("/").filter(Boolean);

  if (host === "github.com" || host === "www.github.com") {
    if (segments.length !== 2) {
      return invalid("Link to the repository root, for example https://github.com/owner/repo.");
    }
    const owner = segments[0];
    const rawName = segments[1];
    const name = rawName.toLowerCase().endsWith(".git") ? rawName.slice(0, -4) : rawName;

    if (!SEGMENT.test(owner) || owner === "." || owner === "..") {
      return invalid("That repository owner is not valid.");
    }
    if (!SEGMENT.test(name) || name === "." || name === "..") {
      return invalid("That repository name is not valid.");
    }

    return {
      ok: true,
      value: {
        kind: "repo",
        owner,
        name,
        canonicalUrl: `https://github.com/${owner}/${name}`,
      },
    };
  }

  if (host === "gist.github.com" || host === "www.gist.github.com") {
    let owner: string | null = null;
    let gistId: string | null = null;

    if (segments.length === 1) {
      gistId = segments[0];
    } else if (segments.length === 2) {
      owner = segments[0];
      gistId = segments[1];
      if (!SEGMENT.test(owner)) return invalid("That gist owner is not valid.");
    } else {
      return invalid("Link to the gist itself, not a file inside it.");
    }

    if (!gistId || !GIST_ID.test(gistId)) return invalid("That gist id is not valid.");

    const canonicalUrl = owner
      ? `https://gist.github.com/${owner}/${gistId}`
      : `https://gist.github.com/${gistId}`;

    return { ok: true, value: { kind: "gist", gistId, owner, canonicalUrl } };
  }

  return invalid("Only github.com repositories and gist.github.com links are accepted.");
}

/** Entry paths come from a manifest, so they must stay inside the repository. */
export function normalizeEntryPath(path: string): string | null {
  const trimmed = path.trim().replace(/^\.\//, "").replace(/^\/+/, "");
  if (!trimmed || trimmed.length > 240) return null;
  if (trimmed.includes("..") || trimmed.includes("\\") || trimmed.includes("\0")) return null;
  if (!/^[A-Za-z0-9._\-/]+$/.test(trimmed)) return null;
  return trimmed;
}

export function isJavaScriptPath(path: string): boolean {
  return /\.(js|mjs|cjs)$/i.test(path);
}

export function isTypeScriptPath(path: string): boolean {
  return /\.(ts|tsx|mts|cts)$/i.test(path);
}
