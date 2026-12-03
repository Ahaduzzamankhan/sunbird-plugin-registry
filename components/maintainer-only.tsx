import { ShieldAlert } from "lucide-react";
import { ButtonLink } from "./ui/button";
import { MAINTAINER_GITHUB_LOGINS } from "@/lib/constants";
import type { SessionUser } from "@/lib/types";

export function MaintainerOnly({ user }: { user: SessionUser | null }) {
  return (
    <div className="mx-auto max-w-lg space-y-5 py-10 text-center">
      <span className="mx-auto grid size-11 place-items-center rounded-full bg-surface-2 text-on-surface-variant">
        <ShieldAlert aria-hidden="true" className="size-5" />
      </span>
      <div className="space-y-2">
        <h1 className="text-xl font-semibold">Maintainers only</h1>
        <p className="text-sm text-on-surface-variant">
          {user
            ? `@${user.username} is not on the maintainer list.`
            : "Sign in with a maintainer GitHub account to review submissions."}
        </p>
        <p className="text-xs text-on-surface-variant">
          Authorized accounts: {MAINTAINER_GITHUB_LOGINS.map((login) => `@${login}`).join(", ")}.
        </p>
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        <ButtonLink href="/" variant="outlined" size="sm">
          Back to catalog
        </ButtonLink>
        {user ? (
          <ButtonLink href="/dashboard" size="sm">
            My submissions
          </ButtonLink>
        ) : (
          <ButtonLink href="/signin?next=/admin" size="sm">
            Sign in
          </ButtonLink>
        )}
      </div>
    </div>
  );
}
