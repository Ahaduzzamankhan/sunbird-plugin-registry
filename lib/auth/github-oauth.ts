import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { AUTH_STATE_SECRET, GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET } from "@/lib/config";

/**
 * First-party GitHub OAuth. The browser talks to GitHub directly; this module
 * only builds the authorize URL and exchanges the returned code server-side, so
 * the client secret and user token never appear in a URL or the browser.
 */

export const OAUTH_STATE_COOKIE = "sunbird_oauth_state";
export const OAUTH_STATE_TTL_SECONDS = 600;

/**
 * Environment variables that still need a value before GitHub sign-in can work.
 * The callback must have all of them: a code exchange without the client secret
 * always fails, so the flow is refused before GitHub is contacted.
 */
export function missingOAuthConfig(): string[] {
  const missing: string[] = [];
  if (!GITHUB_CLIENT_ID) missing.push("GITHUB_CLIENT_ID");
  if (!GITHUB_CLIENT_SECRET) missing.push("GITHUB_CLIENT_SECRET");
  if (AUTH_STATE_SECRET.length < 32) missing.push("AUTH_STATE_SECRET");
  return missing;
}

export function oauthStartConfigured(): boolean {
  return missingOAuthConfig().length === 0;
}

export function oauthExchangeConfigured(): boolean {
  return oauthStartConfigured();
}

/** Only same-origin paths are accepted as a post-sign-in destination. */
export function safeNext(value: string | null | undefined): string {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return "/dashboard";
  return value;
}

function signState(payload: string): string {
  return createHmac("sha256", AUTH_STATE_SECRET).update(payload).digest("base64url");
}

export function createOAuthState(next: string): { state: string; cookieValue: string } {
  const nonce = randomBytes(24).toString("base64url");
  const expires = Math.floor(Date.now() / 1000) + OAUTH_STATE_TTL_SECONDS;
  const destination = Buffer.from(safeNext(next)).toString("base64url");
  const payload = `${nonce}.${expires}.${destination}`;
  return { state: nonce, cookieValue: `${payload}.${signState(payload)}` };
}

export function verifyOAuthState(
  cookieValue: string | undefined,
  state: string | null,
): { next: string } | null {
  if (!cookieValue || !state) return null;

  const parts = cookieValue.split(".");
  if (parts.length !== 4) return null;

  const [nonce, expires, destination, signature] = parts;
  const expected = signState(`${nonce}.${expires}.${destination}`);
  const provided = Buffer.from(signature);
  const computed = Buffer.from(expected);
  if (provided.length !== computed.length || !timingSafeEqual(provided, computed)) return null;
  if (nonce !== state) return null;
  if (Number(expires) <= Math.floor(Date.now() / 1000)) return null;

  return { next: safeNext(Buffer.from(destination, "base64url").toString("utf8")) };
}

export function redirectUriFor(origin: string): string {
  return `${origin.replace(/\/+$/, "")}/api/auth/github/callback`;
}

export function githubAuthorizeUrl(origin: string, state: string): string {
  const params = new URLSearchParams({
    client_id: GITHUB_CLIENT_ID,
    redirect_uri: redirectUriFor(origin),
    state,
    scope: "read:user",
    allow_signup: "true",
  });
  return `https://github.com/login/oauth/authorize?${params.toString()}`;
}

interface TokenResponse {
  access_token?: string;
  error?: string;
  error_description?: string;
}

/** Exchanges the one-time code for a GitHub user token. Never logged. */
export async function exchangeGitHubCode(code: string, redirectUri: string): Promise<string> {
  const response = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify({
      client_id: GITHUB_CLIENT_ID,
      client_secret: GITHUB_CLIENT_SECRET,
      code,
      redirect_uri: redirectUri,
    }),
  });

  if (!response.ok) {
    throw new Error(`GitHub rejected the code exchange with status ${response.status}.`);
  }

  const payload = (await response.json()) as TokenResponse;
  if (!payload.access_token) {
    throw new Error(payload.error_description ?? payload.error ?? "GitHub returned no access token.");
  }
  return payload.access_token;
}

/**
 * Exchanges a Firebase custom token for an ID token server-side, so the app can
 * mint a session cookie without loading the web SDK or exposing an ID token.
 */
export async function idTokenFromCustomToken(customToken: string, apiKey: string): Promise<string> {
  const response = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=${encodeURIComponent(apiKey)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: customToken, returnSecureToken: true }),
    },
  );

  if (!response.ok) {
    throw new Error(`Firebase refused the custom token with status ${response.status}.`);
  }

  const payload = (await response.json()) as { idToken?: string };
  if (!payload.idToken) throw new Error("Firebase returned no ID token.");
  return payload.idToken;
}
