import { Alert } from "./ui/alert";
import { GithubMark } from "./icons/github-mark";
import { SignInPanel } from "./sign-in-panel";
import { firebaseClientConfigured } from "@/lib/firebase/client";
import { isAdminConfigured } from "@/lib/firebase/admin";

/**
 * Inline sign-in prompt for protected pages. Rendering it keeps the response a
 * normal page instead of a delayed client-side redirect.
 */
export function SignInGate({
  next,
  title,
  description,
}: {
  next: string;
  title: string;
  description: string;
}) {
  const serverReady = isAdminConfigured();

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

      {serverReady && firebaseClientConfigured ? <SignInPanel next={next} /> : null}
    </div>
  );
}
