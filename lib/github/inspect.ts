import { MAX_ARTIFACT_BYTES } from "@/lib/config";
import type { PluginManifest, ValidationCheck } from "@/lib/types";
import {
  checksumOf,
  manifestFromHeader,
  parseHeaderMetadata,
  parseManifest,
  validateArtifact,
} from "@/lib/plugins/artifact";
import { findInstallationForRepo, getInstallationToken, githubAppInstallUrl, type InstallationInfo } from "./app";
import { GitHubError, fetchRawFile, githubRequest } from "./client";
import { isJavaScriptPath, isTypeScriptPath, normalizeEntryPath, parseRepositoryUrl } from "./url";

const MANIFEST_PATH = "sunbird.plugin.json";
const CONTENTS_API_LIMIT = 1_000_000;

export interface InspectUser {
  githubId: string;
  username: string;
}

export interface InspectOptions {
  repositoryUrl: string;
  user: InspectUser;
  /** GitHub OAuth token from the sign-in flow, used only to prove push access. */
  userAccessToken?: string | null;
}

export interface InspectionResult {
  ok: boolean;
  repositoryUrl: string;
  source: "github" | "gist";
  owner: string;
  repoName: string;
  defaultBranch: string;
  commitSha: string | null;
  manifest: PluginManifest | null;
  entry: string | null;
  sizeBytes: number;
  checksum: string | null;
  permissions: string[];
  checks: ValidationCheck[];
  deliverableUrl: string | null;
  packageVersion: string | null;
  suggestedName: string | null;
  access: "owner" | "collaborator" | "installation" | "none";
}

interface RepoResponse {
  id: number;
  name: string;
  full_name: string;
  private: boolean;
  default_branch: string;
  html_url: string;
  owner: { id: number; login: string; avatar_url?: string } | null;
  permissions?: { admin?: boolean; push?: boolean };
}

interface CommitResponse {
  sha: string;
}

interface ContentsResponse {
  type: string;
  path: string;
  size: number;
  content?: string;
  encoding?: string;
}

interface TreeResponse {
  tree: { path: string; type: string; size?: number }[];
  truncated: boolean;
}

interface GistFile {
  filename: string;
  size: number;
  content?: string;
  truncated?: boolean;
}

interface GistResponse {
  id: string;
  html_url: string;
  owner: { id: number; login: string } | null;
  files: Record<string, GistFile>;
  history?: { version: string }[];
}

class Checks {
  readonly items: ValidationCheck[] = [];

  add(id: string, label: string, status: ValidationCheck["status"], detail?: string): void {
    this.items.push({ id, label, status, detail });
  }

  get failed(): boolean {
    return this.items.some((item) => item.status === "fail");
  }
}

function base(overrides: Partial<InspectionResult> & Pick<InspectionResult, "repositoryUrl" | "source" | "owner" | "repoName" | "defaultBranch" | "checks">): InspectionResult {
  return {
    ok: false,
    commitSha: null,
    manifest: null,
    entry: null,
    sizeBytes: 0,
    checksum: null,
    permissions: [],
    deliverableUrl: null,
    packageVersion: null,
    suggestedName: null,
    access: "none",
    ...overrides,
  };
}

function decodeContent(file: ContentsResponse): string | null {
  if (!file.content) return null;
  if (file.encoding && file.encoding !== "base64") return null;
  try {
    return Buffer.from(file.content.replace(/\n/g, ""), "base64").toString("utf8");
  } catch {
    return null;
  }
}

async function readContentsFile(
  owner: string,
  repo: string,
  path: string,
  ref: string,
  token: string | null,
  maxBytes: number,
): Promise<{ content: string; size: number } | null> {
  let file: ContentsResponse;
  try {
    file = await githubRequest<ContentsResponse>(
      `/repos/${owner}/${repo}/contents/${path}?ref=${ref}`,
      { token },
    );
  } catch (error) {
    if (error instanceof GitHubError && error.code === "not_found") return null;
    throw error;
  }

  if (file.type !== "file") return null;
  if (file.size > maxBytes) {
    throw new GitHubError("too_large", `${path} is larger than the ${maxBytes} byte limit.`, 413);
  }
  const decoded = decodeContent(file);
  if (decoded === null) return null;
  return { content: decoded, size: file.size };
}

function pickEntry(
  files: { path: string; size?: number }[],
  manifestEntry: string | undefined,
  packageMain: string | undefined,
  checks: Checks,
): { path: string | null; rawUrlPath: string | null } {
  const jsPaths = files.filter((file) => isJavaScriptPath(file.path)).map((file) => file.path);
  const distPaths = jsPaths.filter((path) => path.startsWith("dist/"));

  const resolve = (candidate: string, from: string): string | null => {
    const normalized = normalizeEntryPath(candidate);
    if (!normalized) {
      checks.add("artifact-entry", "Entry file", "fail", `The ${from} entry path is not a safe relative path.`);
      return null;
    }
    if (isTypeScriptPath(normalized)) {
      checks.add(
        "artifact-entry",
        "Entry file",
        "fail",
        `The ${from} entry points to ${normalized}. TypeScript sources are not installable.`,
      );
      return null;
    }
    if (!isJavaScriptPath(normalized)) {
      checks.add("artifact-entry", "Entry file", "fail", `The ${from} entry must be a .js file.`);
      return null;
    }
    if (!files.some((file) => file.path === normalized)) {
      checks.add("artifact-entry", "Entry file", "fail", `${normalized} does not exist at this commit.`);
      return null;
    }
    return normalized;
  };

  if (manifestEntry) {
    const resolved = resolve(manifestEntry, "manifest");
    if (!resolved) return { path: null, rawUrlPath: null };
    if (!resolved.startsWith("dist/")) {
      checks.add(
        "artifact-entry",
        "Entry file",
        "warn",
        `${resolved} is outside dist/. The registry expects compiled files under dist/.`,
      );
    } else {
      checks.add("artifact-entry", "Entry file", "pass", resolved);
    }
    return { path: resolved, rawUrlPath: resolved };
  }

  if (packageMain) {
    const resolved = resolve(packageMain, "package.json");
    if (resolved) {
      if (resolved.startsWith("dist/")) {
        checks.add("artifact-entry", "Entry file", "pass", resolved);
      } else {
        checks.add(
          "artifact-entry",
          "Entry file",
          "warn",
          `${resolved} is outside dist/. The registry expects compiled files under dist/.`,
        );
      }
      return { path: resolved, rawUrlPath: resolved };
    }
  }

  const preferred = ["dist/plugin.js", "dist/index.js"];
  for (const candidate of preferred) {
    if (jsPaths.includes(candidate)) {
      checks.add("artifact-entry", "Entry file", "pass", candidate);
      return { path: candidate, rawUrlPath: candidate };
    }
  }

  if (distPaths.length === 1) {
    checks.add("artifact-entry", "Entry file", "pass", distPaths[0]);
    return { path: distPaths[0], rawUrlPath: distPaths[0] };
  }

  if (distPaths.length > 1) {
    checks.add(
      "artifact-entry",
      "Entry file",
      "fail",
      `Several JavaScript files exist under dist/ (${distPaths.slice(0, 5).join(", ")}). Set "entry" in sunbird.plugin.json.`,
    );
    return { path: null, rawUrlPath: null };
  }

  const rootOnly = jsPaths.filter((path) => !path.includes("/"));
  checks.add(
    "artifact-entry",
    "Entry file",
    "fail",
    rootOnly.length > 0
      ? `Found ${rootOnly[0]} at the repository root. Commit the compiled bundle to dist/plugin.js.`
      : "No compiled JavaScript found under dist/.",
  );
  return { path: null, rawUrlPath: null };
}

async function inspectRepo(
  owner: string,
  repoName: string,
  canonicalUrl: string,
  options: InspectOptions,
  checks: Checks,
): Promise<InspectionResult> {
  const installUrl = githubAppInstallUrl();
  const installHint = installUrl
    ? `Install the Sunbird GitHub App on the repository (${installUrl}) or submit from the account that owns it.`
    : "Submit from the account that owns the repository.";

  // A user token is only used after GitHub confirms it belongs to this account.
  let userToken: string | null = null;
  if (options.userAccessToken) {
    try {
      const viewer = await githubRequest<{ id: number; login: string }>("/user", {
        token: options.userAccessToken,
      });
      if (String(viewer.id) === options.user.githubId) userToken = options.userAccessToken;
    } catch {
      userToken = null;
    }
  }

  let installation: InstallationInfo | null = null;
  try {
    installation = await findInstallationForRepo(owner, repoName);
  } catch (error) {
    if (error instanceof GitHubError && error.code === "rate_limited") throw error;
    installation = null;
  }

  let installationToken: string | null = null;
  if (installation) {
    try {
      installationToken = await getInstallationToken(installation.id);
    } catch (error) {
      checks.add(
        "app-token",
        "GitHub App access",
        "warn",
        `Installed, but a token could not be issued: ${(error as Error).message}`,
      );
    }
  }

  const attempts: { token: string | null; label: "user" | "installation" | "anonymous" }[] = [];
  if (userToken) attempts.push({ token: userToken, label: "user" });
  if (installationToken) attempts.push({ token: installationToken, label: "installation" });
  attempts.push({ token: null, label: "anonymous" });

  let repo: RepoResponse | null = null;
  let viewerCanPush = false;
  let effectiveToken: string | null = null;
  let lastError: unknown = null;

  for (const attempt of attempts) {
    try {
      const data = await githubRequest<RepoResponse>(
        `/repos/${owner}/${repoName}`,
        { token: attempt.token },
      );
      repo = data;
      effectiveToken = attempt.token;
      viewerCanPush = attempt.label === "user" && data.permissions?.push === true;
      break;
    } catch (error) {
      lastError = error;
      if (error instanceof GitHubError && (error.code === "not_found" || error.code === "unauthorized")) {
        continue;
      }
      if (error instanceof GitHubError && error.code === "rate_limited" && attempt.token === null) {
        continue;
      }
      throw error;
    }
  }

  if (!repo) {
    checks.add(
      "repository-exists",
      "Repository",
      "fail",
      lastError instanceof GitHubError && lastError.code === "rate_limited"
        ? "GitHub rate limit reached while reading the repository. Try again shortly."
        : `GitHub could not read this repository. It may not exist, or it is private and the App is not installed. ${installHint}`,
    );
    return base({ repositoryUrl: canonicalUrl, source: "github", owner, repoName, defaultBranch: "unknown", checks: checks.items });
  }

  const ownerAccountId = repo.owner ? String(repo.owner.id) : "";
  checks.add(
    "repository-exists",
    "Repository",
    "pass",
    `${repo.full_name}${repo.private ? " (private)" : ""}`,
  );

  let access: InspectionResult["access"] = "none";
  if (viewerCanPush) access = "collaborator";
  else if (ownerAccountId && ownerAccountId === options.user.githubId) access = "owner";
  else if (installation && installation.accountId === options.user.githubId) access = "installation";

  if (access === "none") {
    checks.add(
      "repository-access",
      "Repository access",
      "fail",
      `This account does not control ${repo.full_name}. ${installHint}`,
    );
  } else {
    checks.add("repository-access", "Repository access", "pass", `Verified as ${access}.`);
  }

  const branch = repo.default_branch || "main";
  let commitSha: string;
  try {
    const commit = await githubRequest<CommitResponse>(
      `/repos/${owner}/${repoName}/commits/${encodeURIComponent(branch)}`,
      { token: effectiveToken },
    );
    commitSha = commit.sha;
    checks.add("commit", "Commit", "pass", `${commitSha.slice(0, 7)} on ${branch}`);
  } catch (error) {
    checks.add(
      "commit",
      "Commit",
      "fail",
      error instanceof GitHubError && error.code === "not_found"
        ? `Default branch ${branch} has no commits.`
        : "Could not read the current commit.",
    );
    return base({
      repositoryUrl: canonicalUrl,
      source: "github",
      owner,
      repoName,
      defaultBranch: branch,
      checks: checks.items,
      access,
    });
  }

  let manifestRaw: string | null = null;
  try {
    const file = await readContentsFile(owner, repoName, MANIFEST_PATH, commitSha, effectiveToken, 256 * 1024);
    manifestRaw = file?.content ?? null;
  } catch (error) {
    checks.add(
      "manifest",
      "sunbird.plugin.json",
      "warn",
      error instanceof GitHubError && error.code === "too_large"
        ? "Manifest is larger than 256 KB and was ignored."
        : "Manifest could not be read.",
    );
  }

  const manifestResult = parseManifest(manifestRaw);
  if (!checks.items.some((item) => item.id === "manifest")) {
    checks.add(manifestResult.check.id, manifestResult.check.label, manifestResult.check.status, manifestResult.check.detail);
  }

  let packageVersion: string | null = null;
  let packageMain: string | undefined;
  try {
    const pkg = await readContentsFile(owner, repoName, "package.json", commitSha, effectiveToken, 128 * 1024);
    if (pkg) {
      try {
        const parsed = JSON.parse(pkg.content) as { version?: unknown; main?: unknown; name?: unknown };
        if (typeof parsed.version === "string") packageVersion = parsed.version.trim().slice(0, 40);
        if (typeof parsed.main === "string") packageMain = parsed.main;
      } catch {
        checks.add("package-json", "package.json", "warn", "package.json is not valid JSON; it was ignored.");
      }
    }
  } catch {
    // package.json is optional.
  }

  let files: { path: string; size?: number }[] = [];
  try {
    const tree = await githubRequest<TreeResponse>(
      `/repos/${owner}/${repoName}/git/trees/${commitSha}?recursive=1`,
      { token: effectiveToken },
    );
    files = tree.tree.filter((entry) => entry.type === "blob").map((entry) => ({ path: entry.path, size: entry.size }));
    if (tree.truncated) {
      checks.add("tree", "Repository tree", "warn", "The repository tree is very large; only part of it was listed.");
    }
  } catch {
    checks.add("tree", "Repository tree", "warn", "Could not list the repository tree.");
  }

  const selected = pickEntry(files, manifestResult.manifest?.entry, packageMain, checks);
  if (!selected.path) {
    return base({
      repositoryUrl: canonicalUrl,
      source: "github",
      owner,
      repoName,
      defaultBranch: branch,
      commitSha,
      manifest: manifestResult.manifest,
      checks: checks.items,
      packageVersion,
      access,
    });
  }

  let artifactContent: string | null = null;
  let artifactSize = 0;
  try {
    const listEntry = files.find((file) => file.path === selected.path);
    artifactSize = listEntry?.size ?? 0;
    if (artifactSize > MAX_ARTIFACT_BYTES) {
      checks.add(
        "artifact-size",
        "File size",
        "fail",
        `Artifact is ${artifactSize} bytes; the limit is ${MAX_ARTIFACT_BYTES} bytes.`,
      );
      return base({
        repositoryUrl: canonicalUrl,
        source: "github",
        owner,
        repoName,
        defaultBranch: branch,
        commitSha,
        manifest: manifestResult.manifest,
        entry: selected.path,
        sizeBytes: artifactSize,
        checks: checks.items,
        packageVersion,
        access,
      });
    }

    if (artifactSize > CONTENTS_API_LIMIT) {
      artifactContent = await fetchRawFile(
        `https://raw.githubusercontent.com/${owner}/${repoName}/${commitSha}/${selected.path}`,
        MAX_ARTIFACT_BYTES,
      );
    } else {
      const file = await readContentsFile(
        owner,
        repoName,
        selected.path,
        commitSha,
        effectiveToken,
        MAX_ARTIFACT_BYTES,
      );
      artifactContent = file?.content ?? null;
      if (file) artifactSize = file.size;
    }
  } catch (error) {
    checks.add(
      "artifact-read",
      "Artifact read",
      "fail",
      error instanceof GitHubError ? error.message : "Could not read the artifact.",
    );
    return base({
      repositoryUrl: canonicalUrl,
      source: "github",
      owner,
      repoName,
      defaultBranch: branch,
      commitSha,
      manifest: manifestResult.manifest,
      entry: selected.path,
      sizeBytes: artifactSize,
      checks: checks.items,
      packageVersion,
      access,
    });
  }

  if (artifactContent === null) {
    checks.add("artifact-read", "Artifact read", "fail", "The artifact could not be read from this commit.");
    return base({
      repositoryUrl: canonicalUrl,
      source: "github",
      owner,
      repoName,
      defaultBranch: branch,
      commitSha,
      manifest: manifestResult.manifest,
      entry: selected.path,
      sizeBytes: artifactSize,
      checks: checks.items,
      packageVersion,
      access,
    });
  }

  const validation = validateArtifact({
    content: artifactContent,
    path: selected.path,
    sizeBytes: artifactSize || Buffer.byteLength(artifactContent, "utf8"),
    maxBytes: MAX_ARTIFACT_BYTES,
  });
  for (const item of validation.checks) checks.add(item.id, item.label, item.status, item.detail);

  const checksum = checksumOf(artifactContent);
  checks.add("checksum", "SHA-256 checksum", "pass", checksum);

  const headerManifest = manifestFromHeader(parseHeaderMetadata(artifactContent));
  const manifest = manifestResult.manifest ?? headerManifest;
  if (manifest && manifestResult.manifest?.version && headerManifest?.version && manifestResult.manifest.version !== headerManifest.version) {
    checks.add(
      "version-consistency",
      "Version",
      "warn",
      `Manifest declares ${manifestResult.manifest.version} but the file header declares ${headerManifest.version}.`,
    );
  }

  const deliverableUrl = `https://raw.githubusercontent.com/${owner}/${repoName}/${commitSha}/${selected.path}`;

  return {
    ok: !checks.failed,
    repositoryUrl: canonicalUrl,
    source: "github",
    owner,
    repoName,
    defaultBranch: branch,
    commitSha,
    manifest,
    entry: selected.path,
    sizeBytes: artifactSize,
    checksum,
    permissions: manifest?.permissions ?? validation.permissions,
    checks: checks.items,
    deliverableUrl,
    packageVersion,
    suggestedName: manifestResult.manifest?.name ?? null,
    access,
  };
}

async function inspectGist(
  gistId: string,
  urlOwner: string | null,
  canonicalUrl: string,
  options: InspectOptions,
  checks: Checks,
): Promise<InspectionResult> {
  let gist: GistResponse;
  try {
    gist = await githubRequest<GistResponse>(`/gists/${encodeURIComponent(gistId)}`);
  } catch (error) {
    checks.add(
      "repository-exists",
      "Gist",
      "fail",
      error instanceof GitHubError && error.code === "not_found"
        ? "That gist does not exist or is not public."
        : "Could not read that gist.",
    );
    return base({
      repositoryUrl: canonicalUrl,
      source: "gist",
      owner: urlOwner ?? "unknown",
      repoName: gistId,
      defaultBranch: "gist",
      checks: checks.items,
    });
  }

  const owner = gist.owner?.login ?? urlOwner ?? "unknown";
  const ownerId = gist.owner ? String(gist.owner.id) : "";
  checks.add("repository-exists", "Gist", "pass", `gist ${gist.id}`);

  if (!ownerId || ownerId !== options.user.githubId) {
    checks.add("repository-access", "Gist access", "fail", "Submit from the GitHub account that owns this gist.");
    return base({
      repositoryUrl: canonicalUrl,
      source: "gist",
      owner,
      repoName: gistId,
      defaultBranch: "gist",
      checks: checks.items,
    });
  }
  checks.add("repository-access", "Gist access", "pass", "Verified as owner.");

  const revision = gist.history?.[0]?.version ?? null;
  if (!revision) {
    checks.add("commit", "Revision", "fail", "The gist has no revision history.");
    return base({
      repositoryUrl: canonicalUrl,
      source: "gist",
      owner,
      repoName: gistId,
      defaultBranch: "gist",
      checks: checks.items,
      access: "owner",
    });
  }
  checks.add("commit", "Revision", "pass", revision.slice(0, 7));

  const files = Object.values(gist.files ?? {}).map((file) => ({
    path: file.filename,
    size: file.size,
    content: file.content,
    truncated: file.truncated,
  }));

  const manifestFile = files.find((file) => file.path === MANIFEST_PATH || file.path === `dist/${MANIFEST_PATH}`);
  const manifestResult = parseManifest(manifestFile?.content ?? null);
  checks.add(manifestResult.check.id, manifestResult.check.label, manifestResult.check.status, manifestResult.check.detail);

  const jsPaths = files.filter((file) => isJavaScriptPath(file.path)).map((file) => file.path);
  let entryPath: string | null = null;
  if (manifestResult.manifest?.entry && files.some((file) => file.path === normalizeEntryPath(manifestResult.manifest?.entry ?? ""))) {
    entryPath = normalizeEntryPath(manifestResult.manifest.entry);
  }
  if (!entryPath) {
    const preferred = ["dist/plugin.js", "dist/index.js", jsPaths.find((path) => path.startsWith("dist/"))];
    entryPath = preferred.find((path): path is string => Boolean(path) && jsPaths.includes(path as string)) ?? null;
  }

  const normalizedEntry = entryPath ? normalizeEntryPath(entryPath) : null;
  if (
    !entryPath ||
    !normalizedEntry ||
    !isJavaScriptPath(normalizedEntry) ||
    isTypeScriptPath(normalizedEntry)
  ) {
    checks.add(
      "artifact-entry",
      "Entry file",
      "fail",
      jsPaths.length > 0
        ? "Compiled JavaScript must live under dist/ (for example dist/plugin.js)."
        : "No JavaScript file found in this gist.",
    );
    return base({
      repositoryUrl: canonicalUrl,
      source: "gist",
      owner,
      repoName: gistId,
      defaultBranch: "gist",
      commitSha: revision,
      manifest: manifestResult.manifest,
      checks: checks.items,
      access: "owner",
    });
  }

  entryPath = normalizedEntry;
  const file = files.find((item) => item.path === entryPath);
  if (!file || typeof file.content !== "string" || file.truncated) {
    checks.add(
      "artifact-read",
      "Artifact read",
      "fail",
      "The gist file is too large to inspect (over 1 MB) or its content is unavailable.",
    );
    return base({
      repositoryUrl: canonicalUrl,
      source: "gist",
      owner,
      repoName: gistId,
      defaultBranch: "gist",
      commitSha: revision,
      manifest: manifestResult.manifest,
      entry: entryPath,
      checks: checks.items,
      access: "owner",
    });
  }

  const sizeBytes = file.size;
  const validation = validateArtifact({
    content: file.content,
    path: entryPath,
    sizeBytes,
    maxBytes: MAX_ARTIFACT_BYTES,
  });
  for (const item of validation.checks) checks.add(item.id, item.label, item.status, item.detail);

  const checksum = checksumOf(file.content);
  checks.add("checksum", "SHA-256 checksum", "pass", checksum);

  const headerManifest = manifestFromHeader(parseHeaderMetadata(file.content));

  return {
    ok: !checks.failed,
    repositoryUrl: canonicalUrl,
    source: "gist",
    owner,
    repoName: gistId,
    defaultBranch: "gist",
    commitSha: revision,
    manifest: manifestResult.manifest ?? headerManifest,
    entry: entryPath,
    sizeBytes,
    checksum,
    permissions: (manifestResult.manifest ?? headerManifest)?.permissions ?? validation.permissions,
    checks: checks.items,
    deliverableUrl: `https://gist.githubusercontent.com/${owner}/${gistId}/raw/${revision}/${entryPath}`,
    packageVersion: null,
    suggestedName: manifestResult.manifest?.name ?? null,
    access: "owner",
  };
}

export async function inspectRepository(options: InspectOptions): Promise<InspectionResult> {
  const checks = new Checks();
  const parsed = parseRepositoryUrl(options.repositoryUrl);

  if (!parsed.ok) {
    checks.add("repository-url", "Repository URL", "fail", parsed.error);
    return base({
      repositoryUrl: options.repositoryUrl.slice(0, 300),
      source: "github",
      owner: "unknown",
      repoName: "unknown",
      defaultBranch: "unknown",
      checks: checks.items,
    });
  }

  const value = parsed.value;
  checks.add("repository-url", "Repository URL", "pass", value.canonicalUrl);

  if (value.kind === "gist") {
    return inspectGist(value.gistId, value.owner, value.canonicalUrl, options, checks);
  }
  return inspectRepo(value.owner, value.name, value.canonicalUrl, options, checks);
}
