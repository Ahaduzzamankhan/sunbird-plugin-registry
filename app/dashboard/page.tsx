import type { Metadata } from "next";
import Link from "next/link";
import { PackagePlus, Plus } from "lucide-react";
import { ValidationList } from "@/components/validation-list";
import { SetupNotice } from "@/components/setup-notice";
import { Alert } from "@/components/ui/alert";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Panel } from "@/components/ui/panel";
import { StatusBadge } from "@/components/ui/status-badge";
import { SignInGate } from "@/components/sign-in-gate";
import { MAX_PENDING_SUBMISSIONS } from "@/lib/config";
import { getSessionUser } from "@/lib/auth/session";
import { isAdminConfigured } from "@/lib/firebase/admin";
import { listSubmissions } from "@/lib/plugins/repository";
import { formatDate, shortSha } from "@/lib/utils";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "My submissions",
};

export default async function DashboardPage() {
  const user = await getSessionUser();
  if (!user) {
    return (
      <SignInGate
        next="/dashboard"
        title="Sign in to see your submissions"
        description="Submissions and review decisions are linked to your GitHub account."
      />
    );
  }

  const ready = isAdminConfigured();

  let submissions: Awaited<ReturnType<typeof listSubmissions>> = [];
  let error: string | null = null;

  if (ready) {
    try {
      submissions = await listSubmissions({ submitterUid: user.uid, limit: 50 });
    } catch (loadError) {
      error = (loadError as Error).message;
    }
  }

  const open = submissions.filter(
    (submission) => submission.status === "pending" || submission.status === "changes_requested",
  ).length;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-outline-variant pb-6">
        <div className="space-y-2">
          <h1 className="text-3xl font-medium tracking-tight sm:text-4xl">My submissions</h1>
          <p className="text-[15px] text-on-surface-variant">
            {open} open of {MAX_PENDING_SUBMISSIONS} allowed · signed in as {user.username}
          </p>
        </div>
        <ButtonLink href="/submit" size="sm">
          <Plus aria-hidden="true" className="size-4" />
          New submission
        </ButtonLink>
      </header>

      {!ready ? <SetupNotice /> : null}

      {error ? (
        <Alert tone="error" title="Submissions could not be loaded">
          {error}
        </Alert>
      ) : null}

      {ready && !error && submissions.length === 0 ? (
        <EmptyState
          icon={PackagePlus}
          title="No submissions yet"
          description="Submit a repository containing a compiled plugin. You will see its review status here."
          action={
            <ButtonLink href="/submit" variant="outlined" size="sm">
              Submit a plugin
            </ButtonLink>
          }
        />
      ) : null}

      <div className="space-y-3">
        {submissions.map((submission) => {
          const warnings = submission.validation.checks.filter((check) => check.status === "warn").length;
          const failures = submission.validation.checks.filter((check) => check.status === "fail").length;

          return (
            <Panel key={submission.id}>
              <div className="flex flex-wrap items-start justify-between gap-3 p-4">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-medium text-on-surface">
                      {submission.status === "approved" ? (
                        <Link href={`/plugins/${submission.pluginId}`} className="hover:text-primary">
                          {submission.name}
                        </Link>
                      ) : (
                        submission.name
                      )}
                    </h2>
                    <StatusBadge status={submission.status} />
                  </div>
                  <p className="text-xs text-on-surface-variant">
                    <a
                      href={submission.repository}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="hover:text-on-surface"
                    >
                      {submission.repository.replace("https://", "")}
                    </a>
                    {" · "}v{submission.version}
                    {" · "}
                    <code>{shortSha(submission.commitSha)}</code>
                  </p>
                </div>
                <p className="text-xs text-on-surface-variant">Submitted {formatDate(submission.createdAt)}</p>
              </div>

              {submission.reviewMessage ? (
                <div className="border-t border-outline-variant p-4">
                  <Alert tone={submission.status === "rejected" ? "error" : "info"} title="Reviewer note">
                    {submission.reviewMessage}
                  </Alert>
                </div>
              ) : null}

              <details className="group border-t border-outline-variant px-4 py-3">
                <summary className="cursor-pointer list-none text-xs text-primary">
                  Inspection results
                  <span className="ml-2 text-on-surface-variant">
                    {failures > 0 ? `${failures} failed` : warnings > 0 ? `${warnings} warnings` : "all passed"}
                  </span>
                </summary>
                <div className="pt-3">
                  <ValidationList checks={submission.validation.checks} />
                </div>
              </details>
            </Panel>
          );
        })}
      </div>
    </div>
  );
}
