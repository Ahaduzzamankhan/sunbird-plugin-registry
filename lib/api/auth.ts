import type { NextRequest } from "next/server";
import { getSessionUser, githubIdFromClaims } from "@/lib/auth/session";
import { APP_ORIGIN, isMaintainerGithubId } from "@/lib/config";
import { forbidden, unauthorized } from "@/lib/errors";
import { getAdminAuth, getDb } from "@/lib/firebase/admin";
import { requestOrigin } from "@/lib/api/http";
import type { SessionUser } from "@/lib/types";

async function profileFor(uid: string): Promise<{
  username: string | null;
  avatarUrl: string | null;
  displayName: string | null;
  githubId: string | null;
}> {
  try {
    const doc = await getDb().collection("users").doc(uid).get();
    if (!doc.exists) return { username: null, avatarUrl: null, displayName: null, githubId: null };
    const data = doc.data() ?? {};
    return {
      username: typeof data.username === "string" ? data.username : null,
      avatarUrl: typeof data.avatarUrl === "string" ? data.avatarUrl : null,
      displayName: typeof data.displayName === "string" ? data.displayName : null,
      githubId: typeof data.githubId === "string" && /^\d{1,20}$/.test(data.githubId) ? data.githubId : null,
    };
  } catch {
    return { username: null, avatarUrl: null, displayName: null, githubId: null };
  }
}

interface ResolvedAuth {
  user: SessionUser;
  via: "bearer" | "cookie";
}

async function resolveBearer(request: NextRequest): Promise<ResolvedAuth | null> {
  const header = request.headers.get("authorization");
  if (!header?.toLowerCase().startsWith("bearer ")) return null;

  const token = header.slice(7).trim();
  if (!token) throw unauthorized("The bearer token is empty.");

  let decoded;
  try {
    decoded = await getAdminAuth().verifyIdToken(token, true);
  } catch {
    throw unauthorized("The bearer token is invalid or expired.");
  }

  const profile = await profileFor(decoded.uid);
  const githubId =
    profile.githubId ??
    githubIdFromClaims(decoded as { uid: string; firebase?: { identities?: Record<string, string[]>; sign_in_provider?: string } });
  if (!githubId) throw forbidden("This token is not linked to a GitHub account.");

  return {
    via: "bearer",
    user: {
      uid: decoded.uid,
      githubId,
      username: profile.username ?? decoded.name ?? "unknown",
      displayName: profile.displayName ?? decoded.name ?? null,
      avatarUrl: profile.avatarUrl ?? decoded.picture ?? null,
      isMaintainer: isMaintainerGithubId(githubId),
    },
  };
}

async function resolveAuth(request: NextRequest): Promise<ResolvedAuth | null> {
  const bearer = await resolveBearer(request);
  if (bearer) return bearer;

  const user = await getSessionUser();
  if (user) return { user, via: "cookie" };
  return null;
}

export function isSameOrigin(request: NextRequest): boolean {
  const origin = request.headers.get("origin");
  // Non-browser clients do not send Origin; they cannot ride a session cookie.
  if (!origin) return true;

  try {
    const originUrl = new URL(origin);
    const allowed = new Set([new URL(requestOrigin(request)).host]);
    if (APP_ORIGIN) {
      try {
        allowed.add(new URL(APP_ORIGIN).host);
      } catch {
        // A malformed APP_ORIGIN must not weaken the check.
      }
    }
    return allowed.has(originUrl.host);
  } catch {
    return false;
  }
}

export async function requireApiUser(request: NextRequest): Promise<SessionUser> {
  const auth = await resolveAuth(request);
  if (!auth) throw unauthorized();

  const mutating = !["GET", "HEAD", "OPTIONS"].includes(request.method.toUpperCase());
  if (auth.via === "cookie" && mutating && !isSameOrigin(request)) {
    throw forbidden("Cross-origin requests cannot use the session cookie. Use a bearer token.");
  }

  return auth.user;
}

export async function requireApiMaintainer(request: NextRequest): Promise<SessionUser> {
  const user = await requireApiUser(request);
  if (!user.isMaintainer || !isMaintainerGithubId(user.githubId)) {
    throw forbidden("Only Sunbird maintainers can perform this action.");
  }
  return user;
}
