import { GithubMark } from "./icons/github-mark";
import { buttonClasses } from "./ui/button";
import { Alert } from "./ui/alert";

const ERRORS: Record<string, string> = {
  denied: "GitHub authorization was cancelled before it finished.",
  state: "The sign-in request expired or did not originate here. Try again.",
  code: "GitHub did not return an authorization code. Try again.",
  slow_down: "Too many sign-in attempts. Wait a minute and try again.",
  oauth_unconfigured: "GitHub sign-in is not configured on this deployment yet.",
  unconfigured: "GitHub sign-in is not configured on this deployment yet.",
  failed: "Sign-in could not be completed. Try again, and check the server log if it repeats.",
};

export function SignInPanel({ next, error }: { next: string; error?: string }) {
  const message = error ? (ERRORS[error] ?? ERRORS.failed) : null;
  const href = `/api/auth/github/start?next=${encodeURIComponent(next)}`;

  return (
    <div className="space-y-4">
      <a href={href} className={buttonClasses("filled", "md", "w-full")} rel="nofollow">
        <GithubMark className="size-4" />
        Continue with GitHub
      </a>

      {message ? <Alert tone="error">{message}</Alert> : null}

      <p className="text-xs leading-relaxed text-on-surface-variant">
        The registry stores your GitHub account ID, username and avatar. Your email and repository
        contents are not stored.
      </p>
    </div>
  );
}
