import type { Metadata } from "next";
import { SignInGate } from "@/components/sign-in-gate";
import { SubmissionForm } from "@/components/submission-form";
import { SetupNotice } from "@/components/setup-notice";
import { getSessionUser } from "@/lib/auth/session";
import { githubAppInstallUrl } from "@/lib/github/app";
import { isAdminConfigured } from "@/lib/firebase/admin";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Submit a plugin",
  description: "Submit a GitHub repository containing a compiled Sunbird plugin for review.",
};

export default async function SubmitPage() {
  const user = await getSessionUser();
  if (!user) {
    return (
      <SignInGate
        next="/submit"
        title="Sign in to submit a plugin"
        description="Submissions are tied to the GitHub account that controls the repository."
      />
    );
  }

  const ready = isAdminConfigured();

  return (
    <div className="mx-auto max-w-2xl space-y-8">
      <header className="space-y-2 border-b border-outline-variant pb-6">
        <h1 className="text-3xl font-medium tracking-tight sm:text-4xl">Submit a plugin</h1>
        <p className="text-[15px] text-on-surface-variant">
          Signed in as <span className="text-on-surface">{user.username}</span>. The repository is
          inspected at its current commit; a maintainer reviews the result.
        </p>
      </header>

      {!ready ? <SetupNotice /> : null}

      {ready ? (
        <SubmissionForm username={user.username} appInstallUrl={githubAppInstallUrl()} />
      ) : null}
    </div>
  );
}
