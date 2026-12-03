import { NextResponse, type NextRequest } from "next/server";
import {
  OAUTH_STATE_COOKIE,
  exchangeGitHubCode,
  idTokenFromCustomToken,
  missingOAuthConfig,
  oauthExchangeConfigured,
  redirectUriFor,
  verifyOAuthState,
} from "@/lib/auth/github-oauth";
import { SESSION_COOKIE, upsertUserProfile } from "@/lib/auth/session";
import { getAdminAuth } from "@/lib/firebase/admin";
import { githubRequest } from "@/lib/github/client";
import { enforceRateLimit, requestOrigin } from "@/lib/api/http";

export const dynamic = "force-dynamic";

const SESSION_DURATION_MS = 14 * 24 * 60 * 60 * 1000;

interface GitHubProfile {
  id: number;
  login: string;
  avatar_url: string;
  name: string | null;
}

function finish(origin: string, path: string): NextResponse {
  const response = NextResponse.redirect(new URL(path, origin));
  response.cookies.set(OAUTH_STATE_COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/api/auth/github",
    maxAge: 0,
  });
  return response;
}

export async function GET(request: NextRequest) {
  const origin = requestOrigin(request);
  const params = request.nextUrl.searchParams;

  if (params.get("error")) return finish(origin, "/signin?error=denied");
  if (!oauthExchangeConfigured()) {
    const missing = missingOAuthConfig();
    console.error(`[auth:github] sign-in is not configured; missing ${missing.join(", ")}`);
    return finish(origin, "/signin?error=unconfigured");
  }

  const verified = verifyOAuthState(
    request.cookies.get(OAUTH_STATE_COOKIE)?.value,
    params.get("state"),
  );
  if (!verified) return finish(origin, "/signin?error=state");

  const code = params.get("code");
  if (!code) return finish(origin, "/signin?error=code");

  try {
    enforceRateLimit(request, { name: "oauth_callback", limit: 20, windowMs: 60_000 });
  } catch {
    return finish(origin, "/signin?error=slow_down");
  }

  try {
    const accessToken = await exchangeGitHubCode(code, redirectUriFor(origin));
    const profile = await githubRequest<GitHubProfile>("/user", { token: accessToken });

    const githubId = String(profile.id);
    const uid = `github:${githubId}`;

    await upsertUserProfile({
      uid,
      githubId,
      username: profile.login,
      displayName: profile.name ?? profile.login,
      avatarUrl: profile.avatar_url,
    });

    // Keep identity in Firebase Auth so the existing session cookie and bearer
    // token paths continue to work unchanged.
    const customToken = await getAdminAuth().createCustomToken(uid, {
      githubId,
      username: profile.login,
    });
    const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY ?? "";
    const idToken = await idTokenFromCustomToken(customToken, apiKey);
    const sessionCookie = await getAdminAuth().createSessionCookie(idToken, {
      expiresIn: SESSION_DURATION_MS,
    });

    const response = NextResponse.redirect(new URL(verified.next, origin));
    response.cookies.set(SESSION_COOKIE, sessionCookie, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: SESSION_DURATION_MS / 1000,
    });
    response.cookies.set(OAUTH_STATE_COOKIE, "", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/api/auth/github",
      maxAge: 0,
    });
    return response;
  } catch (error) {
    console.error(
      "[auth:github] sign-in failed:",
      error instanceof Error ? error.message : "unknown error",
    );
    return finish(origin, "/signin?error=failed");
  }
}
