import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink, GitCommitHorizontal } from "lucide-react";
import { ReviewActions } from "@/components/admin/review-actions";
import { MaintainerOnly } from "@/components/maintainer-only";
import { SignInGate } from "@/components/sign-in-gate";
import { SetupNotice } from "@/components/setup-notice";
import { ValidationList } from "@/components/validation-list";
import { Alert } from "@/components/ui/alert";
import { Chip } from "@/components/ui/chip";
import { Panel, PanelHeader } from "@/components/ui/panel";
import { StatusBadge } from "@/components/ui/status-badge";
import { getSessionUser } from "@/lib/auth/session";
import { isAdminConfigured } from "@/lib/firebase/admin";
import { commitUrl } from "@/lib/plugins/links";
import { getSubmission, listApprovalsForSubmission, listAuditForTarget } from "@/lib/plugins/repository";
import { formatBytes, formatDateTime, shortSha } from "@/lib/utils";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Review submission" };

interface PageProps {
  params: Promise<{ id: string }>;
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2.5">
      <dt className="text-xs text-on-surface-variant">{label}</dt>
      <dd className="min-w-0 text-right text-xs break-words text-on-surface">{children}</dd>
    </div>
  );
}

const DECISION_LABELS: Record<string, string> = {
  approve: "Approved",
  reject: "Rejected",
  request_changes: "Requested changes",
  suspend: "Suspended",
  unsuspend: "Restored",
  feature: "Featured",
  unfeature: "Unfeatured",
};

export default async function AdminSubmissionPage({ params }: PageProps) {
  const { id } = await params;

  const user = await getSessionUser();
  if (!user) {
    return (
      <SignInGate
        next={`/admin/submissions/${id}`}
        title="Maintainer sign-in"
        description="Reviewing submissions requires an authorized GitHub account."
      />
    );
  }
  if (!user.isMaintainer) return <MaintainerOnly user={user} />;

  if (!isAdminConfigured()) {
    return (
      <div className="space-y-4">
        <h1 className="text-3xl font-medium tracking-tight">Review submission</h1>
        <SetupNotice />
      </div>
    );
  }

  let submission;
  try {
    submission = await getSubmission(id);
  } catch (error) {
    return (
      <div className="space-y-4">
        <Alert tone="error" title="The submission could not be loaded">
          {(error as Error).message}
        </Alert>
      </div>
    );
  }

  if (!submission) notFound();

  const [approvals, audit] = await Promise.all([
    listApprovalsForSubmission(submission.id).catch(() => []),
    listAuditForTarget(submission.id, 25).catch(() => []),
  ]);

  const reviewable = submission.status === "pending" || submission.status === "changes_requested";
  const failed = submission.validation.checks.filter((check) => check.status === "fail").length;

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/admin"
          className="inline-flex items-center gap-1.5 text-xs text-on-surface-variant hover:text-on-surface"
        >
          <ArrowLeft aria-hidden="true" className="size-3.5" />
          Review queue
        </Link>
      </div>

      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-3xl font-medium tracking-tight">{submission.name}</h1>
            <StatusBadge status={submission.status} />
          </div>
          <p className="text-sm text-on-surface-variant">
            by @{submission.submitterUsername} · {submission.repository}
          </p>
        </div>
        <a
          href={submission.repository}
          target="_blank"
          rel="noreferrer noopener"
          className="inline-flex items-center gap-1 text-sm text-primary hover:underline"
        >
          Open repository
          <ExternalLink aria-hidden="true" className="size-3.5" />
        </a>
      </header>

      {failed > 0 ? (
        <Alert tone="error" title="This submission has failed checks">
          It cannot be approved until the repository passes inspection. Reject it or request changes.
        </Alert>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
        <div className="space-y-6">
          <Panel>
            <PanelHeader title="Submission" />
            <dl className="divide-y divide-outline-variant px-4 sm:px-5">
              <Row label="Version">{submission.version}</Row>
              <Row label="Submitted">{formatDateTime(submission.createdAt)}</Row>
              <Row label="Submitter">@{submission.submitterUsername}</Row>
              <Row label="Commit">
                <a
                  href={commitUrl(submission)}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="inline-flex items-center gap-1 text-primary hover:underline"
                >
                  <GitCommitHorizontal aria-hidden="true" className="size-3.5" />
                  <code className="text-[11px]">{shortSha(submission.commitSha, 12)}</code>
                </a>
              </Row>
              <Row label="Entry">
                <code className="text-[11px]">{submission.entry}</code>
              </Row>
              <Row label="Size">{formatBytes(submission.sizeBytes)}</Row>
              <Row label="SHA-256">
                <code className="block max-w-full text-[10px] break-all">
                  {submission.checksum.replace(/^sha256:/, "")}
                </code>
              </Row>
              <Row label="Permissions">
                {submission.permissions.length > 0 ? (
                  <span className="flex flex-wrap justify-end gap-1">
                    {submission.permissions.map((permission) => (
                      <Chip key={permission}>{permission}</Chip>
                    ))}
                  </span>
                ) : (
                  "None declared"
                )}
              </Row>
              <Row label="Screenshot">
                {submission.screenshotUrl ? (
                  <a
                    href={submission.screenshotUrl}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="text-primary hover:underline"
                  >
                    Open image
                  </a>
                ) : (
                  "—"
                )}
              </Row>
            </dl>
          </Panel>

          <Panel>
            <PanelHeader title="Description" />
            <div className="space-y-3 p-4 text-sm sm:p-5">
              <p className="text-on-surface-variant">{submission.description}</p>
              {submission.additionalInfo ? (
                <div className="border-t border-outline-variant pt-3">
                  <p className="text-xs font-medium text-on-surface">Additional information</p>
                  <p className="mt-1 whitespace-pre-line text-on-surface-variant">{submission.additionalInfo}</p>
                </div>
              ) : null}
            </div>
          </Panel>

          <Panel>
            <PanelHeader
              title="Repository inspection"
              description={`Checked ${formatDateTime(submission.validation.checkedAt)}`}
            />
            <div className="p-4 sm:p-5">
              <ValidationList checks={submission.validation.checks} />
            </div>
          </Panel>

          <Panel>
            <PanelHeader title="History" description="Decisions and maintainer actions." />
            <div className="divide-y divide-outline-variant">
              {approvals.length === 0 && audit.length === 0 ? (
                <p className="p-4 text-sm text-on-surface-variant">No decisions recorded yet.</p>
              ) : null}

              {approvals.map((approval) => (
                <div key={approval.id} className="space-y-1 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-medium">
                      {DECISION_LABELS[approval.decision] ?? approval.decision}
                      <span className="ml-2 text-xs font-normal text-on-surface-variant">
                        @{approval.reviewerUsername}
                      </span>
                    </p>
                    <p className="text-xs text-on-surface-variant">{formatDateTime(approval.createdAt)}</p>
                  </div>
                  {approval.reason ? <p className="text-xs text-on-surface-variant">{approval.reason}</p> : null}
                  {approval.commitSha ? (
                    <p className="text-[11px] text-on-surface-variant">
                      Commit <code>{shortSha(approval.commitSha, 12)}</code>
                    </p>
                  ) : null}
                </div>
              ))}

              {audit.map((entry) => (
                <div key={entry.id} className="flex items-start justify-between gap-3 p-4">
                  <div>
                    <p className="text-xs text-on-surface">{entry.summary}</p>
                    <p className="text-[11px] text-on-surface-variant">@{entry.actorUsername}</p>
                  </div>
                  <p className="text-[11px] whitespace-nowrap text-on-surface-variant">
                    {formatDateTime(entry.createdAt)}
                  </p>
                </div>
              ))}
            </div>
          </Panel>
        </div>

        <div className="space-y-6 lg:sticky lg:top-24">
          {reviewable ? (
            <ReviewActions submissionId={submission.id} commit={submission.commitSha} />
          ) : (
            <Panel>
              <PanelHeader title="Decision" />
              <div className="space-y-2 p-4 text-sm">
                <StatusBadge status={submission.status} />
                <p className="text-xs text-on-surface-variant">
                  {submission.decidedBy ? `Decided by @${submission.decidedBy}.` : ""}{" "}
                  {submission.decidedAt ? formatDateTime(submission.decidedAt) : ""}
                </p>
                {submission.reviewMessage ? (
                  <p className="text-xs text-on-surface-variant">{submission.reviewMessage}</p>
                ) : null}
              </div>
            </Panel>
          )}

          <Panel>
            <PanelHeader title="Artifact" />
            <div className="space-y-2 p-4 text-xs">
              <a
                href={submission.deliverableUrl}
                target="_blank"
                rel="noreferrer noopener"
                className="block break-all text-primary hover:underline"
              >
                {submission.deliverableUrl}
              </a>
              <p className="text-on-surface-variant">
                Inspect the file at this commit. The registry does not execute it.
              </p>
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}
