import crypto from "node:crypto";
import { GITHUB_APP_ID, GITHUB_APP_PRIVATE_KEY, GITHUB_APP_SLUG, GITHUB_APP_CONFIGURED } from "@/lib/config";
import { GitHubError, githubRequest } from "./client";

/**
 * GitHub App authentication. The App is used to read repositories that the
 * developer has installed it on, with the minimum permissions it was granted
 * (metadata and contents, read-only).
 */

export function isGithubAppConfigured(): boolean {
  return GITHUB_APP_CONFIGURED;
}

export function githubAppInstallUrl(): string | null {
  return GITHUB_APP_SLUG ? `https://github.com/apps/${GITHUB_APP_SLUG}/installations/new` : null;
}

function base64url(input: Buffer | string): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/=+$/, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

let cachedJwt: { value: string; expiresAt: number } | null = null;

/** Signed App JWT, cached until shortly before expiry. */
export function createAppJwt(nowSeconds = Math.floor(Date.now() / 1000)): string {
  if (!GITHUB_APP_ID || !GITHUB_APP_PRIVATE_KEY) {
    throw new GitHubError("app_configuration", "The GitHub App is not configured on the server.", 503);
  }
  if (cachedJwt && cachedJwt.expiresAt > nowSeconds + 90) {
    return cachedJwt.value;
  }

  const header = base64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const payload = base64url(
    JSON.stringify({ iat: nowSeconds - 60, exp: nowSeconds + 540, iss: GITHUB_APP_ID }),
  );

  let signature: string;
  try {
    const signer = crypto.createSign("RSA-SHA256");
    signer.update(`${header}.${payload}`);
    signature = base64url(signer.sign(GITHUB_APP_PRIVATE_KEY));
  } catch (error) {
    throw new GitHubError(
      "app_configuration",
      `The GitHub App private key could not be used: ${(error as Error).message}`,
      503,
    );
  }

  const value = `${header}.${payload}.${signature}`;
  cachedJwt = { value, expiresAt: nowSeconds + 540 };
  return value;
}

export interface InstallationInfo {
  id: number;
  accountId: string;
  accountLogin: string;
}

interface InstallationResponse {
  id: number;
  account: { id: number; login: string } | null;
}

/** Installation covering a repository, or null when the App is not installed. */
export async function findInstallationForRepo(
  owner: string,
  repo: string,
): Promise<InstallationInfo | null> {
  if (!isGithubAppConfigured()) return null;
  try {
    const data = await githubRequest<InstallationResponse>(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/installation`,
      { token: createAppJwt() },
    );
    if (!data.account) return null;
    return { id: data.id, accountId: String(data.account.id), accountLogin: data.account.login };
  } catch (error) {
    if (error instanceof GitHubError && error.code === "not_found") return null;
    throw error;
  }
}

const tokenCache = new Map<number, { token: string; expiresAt: number }>();

export async function getInstallationToken(installationId: number): Promise<string> {
  const cached = tokenCache.get(installationId);
  if (cached && cached.expiresAt > Date.now() + 60_000) return cached.token;

  const data = await githubRequest<{ token: string }>(
    `/app/installations/${installationId}/access_tokens`,
    { token: createAppJwt(), method: "POST", body: {} },
  );

  tokenCache.set(installationId, {
    token: data.token,
    // Installation tokens live for one hour; refresh with a safety margin.
    expiresAt: Date.now() + 55 * 60 * 1000,
  });
  return data.token;
}
