import { NextResponse, type NextRequest } from "next/server";
import { githubIdFromClaims, SESSION_COOKIE, upsertUserProfile } from "@/lib/auth/session";
import { AppError } from "@/lib/errors";
import { enforceRateLimit, ok, readJsonBody, runApi } from "@/lib/api/http";
import { isMaintainerGithubId } from "@/lib/config";
import { badRequest } from "@/lib/errors";
import { FirebaseConfigurationError, getAdminAuth, isAdminConfigured } from "@/lib/firebase/admin";
import { githubRequest } from "@/lib/github/client";
import { getUser } from "@/lib/plugins/repository";

const SESSION_DURATION_MS = 14 * 24 * 60 * 60 * 1000;

interface GitHubProfile {
  id: number;
  login: string;
  avatar_url: string;
  name: string | null;
}

export async function POST(request: NextRequest) {
  return runApi(request, async () => {
    enforceRateLimit(request, { name: "session", limit: 20, windowMs: 60_000 });

    if (!isAdminConfigured()) {
      throw new FirebaseConfigurationError(
        "Session cookies need Firebase Admin credentials on the server. See .env.example.",
      );
    }

    const body = await readJsonBody(request);
    const idToken = typeof body.idToken === "string" ? body.idToken : "";
    const accessToken = typeof body.githubAccessToken === "string" ? body.githubAccessToken : "";
    if (!idToken) throw badRequest("An ID token is required.");

    let decoded;
    try {
      decoded = await getAdminAuth().verifyIdToken(idToken, true);
    } catch {
      throw badRequest("The ID token is invalid or expired.");
    }

    const claimGithubId = githubIdFromClaims(decoded as Parameters<typeof githubIdFromClaims>[0]);
    let githubId: string | null = claimGithubId;
    if (!githubId && !accessToken) throw badRequest("This account is not signed in with GitHub.");

    let username: string | null = null;
    let avatarUrl: string | null = decoded.picture ?? null;
    let displayName: string | null = decoded.name ?? null;

    // GitHub is the only source of truth for the username.
    if (accessToken) {
      try {
        const profile = await githubRequest<GitHubProfile>("/user", { token: accessToken });
        const apiGithubId = String(profile.id);
        if (claimGithubId && claimGithubId !== apiGithubId) {
          throw badRequest("The GitHub token belongs to a different account.");
        }
        // GitHub itself is authoritative for the immutable account ID.
        githubId = apiGithubId;
        username = profile.login;
        avatarUrl = profile.avatar_url;
        displayName = profile.name ?? profile.login;
      } catch (error) {
        if (error instanceof AppError) throw error;
      }
    }

    if (!githubId) throw badRequest("This account is not signed in with GitHub.");

    if (!username) {
      const existing = await getUser(decoded.uid);
      username = existing?.username ?? null;
      avatarUrl = avatarUrl ?? existing?.avatarUrl ?? null;
      displayName = displayName ?? existing?.displayName ?? null;
    }
    if (!username) username = `github-${githubId}`;

    await upsertUserProfile({ uid: decoded.uid, githubId, username, displayName, avatarUrl });

    let sessionCookie: string;
    try {
      sessionCookie = await getAdminAuth().createSessionCookie(idToken, { expiresIn: SESSION_DURATION_MS });
    } catch {
      throw new FirebaseConfigurationError(
        "Firebase could not create a session cookie. Check the Admin service account credentials.",
      );
    }

    const response = ok(request, {
      user: {
        uid: decoded.uid,
        githubId,
        username,
        displayName,
        avatarUrl,
        isMaintainer: isMaintainerGithubId(githubId),
      },
    });

    response.cookies.set(SESSION_COOKIE, sessionCookie, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: SESSION_DURATION_MS / 1000,
    });
    return response;
  });
}

export async function DELETE(request: NextRequest) {
  return runApi(request, async () => {
    const response = NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
    response.cookies.set(SESSION_COOKIE, "", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 0,
    });
    return response;
  });
}

export function OPTIONS() {
  return new NextResponse(null, { status: 204 });
}
