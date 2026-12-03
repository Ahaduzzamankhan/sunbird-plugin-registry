"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Loader2 } from "lucide-react";
import { GithubAuthProvider, signInWithPopup } from "firebase/auth";
import { GithubMark } from "./icons/github-mark";
import { createGithubProvider, getAuthClient } from "@/lib/firebase/client";
import { Alert } from "./ui/alert";
import { Button } from "./ui/button";

function friendlyAuthError(error: unknown): string {
  const code = typeof error === "object" && error && "code" in error ? String((error as { code: unknown }).code) : "";
  switch (code) {
    case "auth/popup-closed-by-user":
    case "auth/cancelled-popup-request":
      return "The GitHub window was closed before sign-in finished.";
    case "auth/popup-blocked":
      return "The browser blocked the GitHub window. Allow pop-ups for this site and try again.";
    case "auth/operation-not-allowed":
      return "GitHub sign-in is not enabled for this Firebase project. Enable it in Firebase Authentication → Sign-in method.";
    case "auth/unauthorized-domain":
      return "This domain is not authorized in Firebase Authentication → Settings → Authorized domains.";
    case "auth/account-exists-with-different-credential":
      return "An account with this email already uses a different sign-in method.";
    case "auth/network-request-failed":
      return "The network request failed. Check your connection and try again.";
    default:
      return (error as Error)?.message || "Sign-in failed.";
  }
}

export function SignInPanel({ next }: { next: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSignIn() {
    setPending(true);
    setError(null);

    try {
      const auth = getAuthClient();
      const result = await signInWithPopup(auth, createGithubProvider());
      const credential = GithubAuthProvider.credentialFromResult(result);
      const idToken = await result.user.getIdToken();

      const response = await fetch("/api/auth/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken, githubAccessToken: credential?.accessToken }),
      });

      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(payload?.error?.message ?? "The server could not start a session.");
      }

      router.push(next);
      router.refresh();
    } catch (signInError) {
      setError(friendlyAuthError(signInError));
      setPending(false);
    }
  }

  return (
    <div className="space-y-4">
      <Button onClick={handleSignIn} disabled={pending} className="w-full">
        {pending ? (
          <Loader2 aria-hidden="true" className="size-4 animate-spin" />
        ) : (
          <GithubMark className="size-4" />
        )}
        {pending ? "Waiting for GitHub" : "Continue with GitHub"}
      </Button>

      {error ? <Alert tone="error">{error}</Alert> : null}

      <p className="text-xs leading-relaxed text-on-surface-variant">
        The registry stores your GitHub account ID, username and avatar. Your email and repository
        contents are not stored.
      </p>
    </div>
  );
}
