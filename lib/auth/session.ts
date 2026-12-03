import { getAdminAuth, getDb, isAdminConfigured } from "@/lib/firebase/admin";
import { isMaintainerGithubId } from "@/lib/config";
import { toDate } from "@/lib/firebase/convert";
import type { SessionUser } from "@/lib/types";
import { cookies } from "next/headers";

export const SESSION_COOKIE = "sunbird_registry_session";

interface DecodedLike {
  uid: string;
  name?: string;
  picture?: string;
  firebase?: {
    identities?: Record<string, string[] | undefined>;
    sign_in_provider?: string;
  };
}

/** The immutable GitHub account id from a Google-signed token. */
export function githubIdFromClaims(decoded: DecodedLike): string | null {
  const identity = decoded.firebase?.identities?.["github.com"];
  if (Array.isArray(identity) && identity.length > 0) {
    const id = String(identity[0]);
    if (/^\d{1,20}$/.test(id)) return id;
  }
  if (decoded.firebase?.sign_in_provider !== "github.com") return null;
  return null;
}

async function loadProfile(uid: string): Promise<{
  username: string | null;
  avatarUrl: string | null;
  displayName: string | null;
  githubId: string | null;
}> {
  try {
    const doc = await getDb().collection("users").doc(uid).get();
    if (!doc.exists) return { username: null, avatarUrl: null, displayName: null, githubId: null };
    const data = doc.data() ?? {};
    const storedId = typeof data.githubId === "string" && /^\d{1,20}$/.test(data.githubId) ? data.githubId : null;
    return {
      username: typeof data.username === "string" ? data.username : null,
      avatarUrl: typeof data.avatarUrl === "string" ? data.avatarUrl : null,
      displayName: typeof data.displayName === "string" ? data.displayName : null,
      githubId: storedId,
    };
  } catch {
    return { username: null, avatarUrl: null, displayName: null, githubId: null };
  }
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const store = await cookies();
  const cookie = store.get(SESSION_COOKIE)?.value;
  if (!cookie) return null;
  if (!isAdminConfigured()) return null;

  try {
    const decoded = (await getAdminAuth().verifySessionCookie(cookie, true)) as DecodedLike;
    const profile = await loadProfile(decoded.uid);
    // The stored ID came from GitHub at sign-in; the signed claim is the fallback.
    const githubId = profile.githubId ?? githubIdFromClaims(decoded);
    if (!githubId) return null;

    return {
      uid: decoded.uid,
      githubId,
      username: profile.username ?? decoded.name ?? "unknown",
      displayName: profile.displayName ?? decoded.name ?? null,
      avatarUrl: profile.avatarUrl ?? decoded.picture ?? null,
      isMaintainer: isMaintainerGithubId(githubId),
    };
  } catch {
    return null;
  }
}

/** Upsert the profile stored for a signed-in developer. */
export async function upsertUserProfile(input: {
  uid: string;
  githubId: string;
  username: string;
  displayName: string | null;
  avatarUrl: string | null;
}): Promise<void> {
  const db = getDb();
  const ref = db.collection("users").doc(input.uid);
  const existing = await ref.get();
  const now = new Date();

  if (!existing.exists) {
    await ref.set({
      uid: input.uid,
      githubId: input.githubId,
      username: input.username,
      displayName: input.displayName,
      avatarUrl: input.avatarUrl,
      role: isMaintainerGithubId(input.githubId) ? "maintainer" : "developer",
      createdAt: now,
      updatedAt: now,
    });
    return;
  }

  const data = existing.data() ?? {};
  await ref.set(
    {
      uid: input.uid,
      githubId: input.githubId,
      username: input.username,
      displayName: input.displayName,
      avatarUrl: input.avatarUrl,
      role: isMaintainerGithubId(input.githubId) ? "maintainer" : "developer",
      createdAt: toDate(data.createdAt),
      updatedAt: now,
    },
    { merge: true },
  );
}
