import { NextResponse, type NextRequest } from "next/server";
import {
  OAUTH_STATE_COOKIE,
  OAUTH_STATE_TTL_SECONDS,
  createOAuthState,
  githubAuthorizeUrl,
  missingOAuthConfig,
  oauthStartConfigured,
  safeNext,
} from "@/lib/auth/github-oauth";
import { enforceRateLimit, requestOrigin } from "@/lib/api/http";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const origin = requestOrigin(request);
  const next = safeNext(request.nextUrl.searchParams.get("next"));

  if (!oauthStartConfigured()) {
    const missing = missingOAuthConfig();
    console.error(`[auth:github] cannot start sign-in; missing ${missing.join(", ")}`);
    return NextResponse.redirect(new URL("/signin?error=oauth_unconfigured", origin));
  }

  try {
    enforceRateLimit(request, { name: "oauth_start", limit: 20, windowMs: 60_000 });
  } catch {
    return NextResponse.redirect(new URL("/signin?error=slow_down", origin));
  }

  const { state, cookieValue } = createOAuthState(next);
  const response = NextResponse.redirect(githubAuthorizeUrl(origin, state));

  response.cookies.set(OAUTH_STATE_COOKIE, cookieValue, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/api/auth/github",
    maxAge: OAUTH_STATE_TTL_SECONDS,
  });

  return response;
}
