import { Alert } from "./ui/alert";
import { GithubMark } from "./icons/github-mark";
import { SignInPanel } from "./sign-in-panel";
import { firebaseClientConfigured } from "@/lib/firebase/client";
import { isAdminConfigured } from "@/lib/firebase/admin";
import { missingOAuthConfig } from "@/lib/auth/github-oauth";

/**
 * Inline sign-in prompt for protected pages. Rendering it keeps the response a
 * normal page instead of a delayed client-side redirect.
 */
export function SignInGate({
  next,
  title,
  description,
  error,
}: {
  next: string;
  title: string;
  description: string;
  error?: string;
}) {
  const serverReady = isAdminConfigured();
  const oauthMissing = missingOAuthConfig();

  return (
    <div className="mx-auto max-w-md space-y-6 py-4">
      <header className="space-y-2">
        <span className="grid size-9 place-items-center rounded-full border border-outline-variant text-on-surface">
          <GithubMark className="size-4.5" />
        </span>
        <h1 className="text-3xl font-medium tracking-tight">{title}</h1>
        <p className="text-[15px] leading-relaxed text-on-surface-variant">{description}</p>
      </header>

      {!serverReady ? (
        <Alert tone="warning" title="Server configuration required">
          Firebase Admin credentials are missing, so the server cannot create a session. Add{" "}
          <code className="text-xs">FIREBASE_PROJECT_ID</code>,{" "}
          <code className="text-xs">FIREBASE_CLIENT_EMAIL</code> and{" "}
          <code className="text-xs">FIREBASE_PRIVATE_KEY</code>, then redeploy.
        </Alert>
      ) : null}

      {!firebaseClientConfigured ? (
        <Alert tone="warning" title="Firebase web configuration required">
          Set <code className="text-xs">NEXT_PUBLIC_FIREBASE_API_KEY</code>,{" "}
          <code className="text-xs">NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN</code>,{" "}
          <code className="text-xs">NEXT_PUBLIC_FIREBASE_PROJECT_ID</code> and{" "}
          <code className="text-xs">NEXT_PUBLIC_FIREBASE_APP_ID</code> to enable GitHub sign-in.
        </Alert>
      ) : null}

      {oauthMissing.length > 0 ? (
        <Alert tone="warning" title="GitHub sign-in configuration required">
          Set {oauthMissing.map((name) => (
            <code key={name} className="text-xs">
              {name}
            </code>
          ))}{" "}
          on the server, then redeploy. <code className="text-xs">AUTH_STATE_SECRET</code> must be at
          least 32 characters. Generate the client secret in the GitHub App settings under{" "}
          <em>Client secrets</em>; it is the only value that cannot be derived from the others.
        </Alert>
      ) : null}

      {serverReady && firebaseClientConfigured && oauthMissing.length === 0 ? (
        <SignInPanel next={next} error={error} />
      ) : null}
    </div>
  );
}
