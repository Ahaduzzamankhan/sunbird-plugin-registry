import type { Metadata } from "next";
import Link from "next/link";
import { ClipboardCheck, Inbox } from "lucide-react";
import { MaintainerOnly } from "@/components/maintainer-only";
import { SignInGate } from "@/components/sign-in-gate";
import { SetupNotice } from "@/components/setup-notice";
import { Alert } from "@/components/ui/alert";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Panel } from "@/components/ui/panel";
import { StatusBadge } from "@/components/ui/status-badge";
import { getSessionUser } from "@/lib/auth/session";
import { isAdminConfigured } from "@/lib/firebase/admin";
import { listPluginsByStatus, listSubmissions } from "@/lib/plugins/repository";
import type { PluginRecord, SubmissionRecord } from "@/lib/types";
import { cn, formatCompact, formatDate, shortSha } from "@/lib/utils";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin",
};

type AdminView = "queue" | "published" | "rejected" | "suspended";

const VIEWS: { value: AdminView; label: string }[] = [
  { value: "queue", label: "Review queue" },
  { value: "published", label: "Published" },
  { value: "rejected", label: "Rejected" },
  { value: "suspended", label: "Suspended" },
];

function isView(value: string | undefined): value is AdminView {
  return VIEWS.some((view) => view.value === value);
}

function TableShell({ children }: { children: React.ReactNode }) {
  return (
    <Panel className="overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-sm">{children}</table>
      </div>
    </Panel>
  );
}

function Th({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <th
      scope="col"
      className={cn(
        "border-b border-outline-variant bg-surface-2/60 px-4 py-2.5 text-xs font-medium text-on-surface-variant",
        className,
      )}
    >
      {children}
    </th>
  );
}

function Td({ children, className }: { children: React.ReactNode; className?: string }) {
  return <td className={cn("border-b border-outline-variant px-4 py-3 align-middle", className)}>{children}</td>;
}

function SubmissionRows({ submissions, actionLabel }: { submissions: SubmissionRecord[]; actionLabel: string }) {
  return submissions.map((submission) => (
    <tr key={submission.id} className="last:[&>td]:border-b-0">
      <Td>
        <Link href={`/admin/submissions/${submission.id}`} className="font-medium hover:text-primary">
          {submission.name}
        </Link>
        <p className="text-xs text-on-surface-variant">
          @{submission.submitterUsername} · v{submission.version}
        </p>
      </Td>
      <Td>
        <StatusBadge status={submission.status} />
      </Td>
      <Td className="text-xs text-on-surface-variant">
        {submission.validation.outcome === "passed"
          ? "All checks passed"
          : submission.validation.outcome === "warnings"
            ? "Warnings"
            : "Failed checks"}
      </Td>
      <Td className="text-xs text-on-surface-variant">
        <code>{shortSha(submission.commitSha)}</code>
        <p>{formatDate(submission.createdAt)}</p>
      </Td>
      <Td className="text-right">
        <ButtonLink href={`/admin/submissions/${submission.id}`} variant="outlined" size="sm">
          {actionLabel}
        </ButtonLink>
      </Td>
    </tr>
  ));
}

function PluginRows({ plugins }: { plugins: PluginRecord[] }) {
  return plugins.map((plugin) => (
    <tr key={plugin.id} className="last:[&>td]:border-b-0">
      <Td>
        <Link href={`/admin/plugins/${plugin.id}`} className="font-medium hover:text-primary">
          {plugin.name}
        </Link>
        <p className="text-xs text-on-surface-variant">
          @{plugin.authorUsername} · v{plugin.version}
          {plugin.featured ? " · Featured" : ""}
        </p>
      </Td>
      <Td>
        <StatusBadge status={plugin.status} />
      </Td>
      <Td className="text-xs text-on-surface-variant">{formatCompact(plugin.downloads)} installs</Td>
      <Td className="text-xs text-on-surface-variant">{formatDate(plugin.updatedAt)}</Td>
      <Td className="text-right">
        <ButtonLink href={`/admin/plugins/${plugin.id}`} variant="outlined" size="sm">
          Manage
        </ButtonLink>
      </Td>
    </tr>
  ));
}

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string }>;
}) {
  const user = await getSessionUser();
  if (!user) {
    return (
      <SignInGate
        next="/admin"
        title="Maintainer sign-in"
        description="Reviewing submissions requires an authorized GitHub account."
      />
    );
  }
  if (!user.isMaintainer) return <MaintainerOnly user={user} />;

  const params = await searchParams;
  const view: AdminView = isView(params.view) ? params.view : "queue";
  const ready = isAdminConfigured();

  let submissions: SubmissionRecord[] = [];
  let plugins: PluginRecord[] = [];
  let error: string | null = null;

  if (ready) {
    try {
      if (view === "queue") {
        const [pending, changes] = await Promise.all([
          listSubmissions({ status: "pending", limit: 50 }),
          listSubmissions({ status: "changes_requested", limit: 50 }),
        ]);
        submissions = [...pending, ...changes].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
      } else if (view === "rejected") {
        submissions = await listSubmissions({ status: "rejected", limit: 50 });
      } else {
        plugins = await listPluginsByStatus(view, 50);
      }
    } catch (loadError) {
      error = (loadError as Error).message;
    }
  }

  const empty = view === "queue" || view === "rejected" ? submissions.length === 0 : plugins.length === 0;

  return (
    <div className="space-y-6">
      <header className="space-y-2 border-b border-outline-variant pb-6">
        <h1 className="text-3xl font-medium tracking-tight sm:text-4xl">Admin</h1>
        <p className="text-[15px] text-on-surface-variant">Signed in as @{user.username} · one approval publishes a plugin.</p>
      </header>

      <nav aria-label="Admin views" className="flex flex-wrap gap-1">
        {VIEWS.map((entry) => (
          <Link
            key={entry.value}
            href={entry.value === "queue" ? "/admin" : `/admin?view=${entry.value}`}
            aria-current={view === entry.value ? "page" : undefined}
            className={cn(
              "rounded-full px-3 py-1.5 text-[13px] transition-colors",
              view === entry.value
                ? "bg-on-surface font-medium text-background"
                : "text-on-surface-variant hover:bg-surface-2 hover:text-on-surface",
            )}
          >
            {entry.label}
          </Link>
        ))}
      </nav>

      {!ready ? <SetupNotice /> : null}

      {error ? (
        <Alert tone="error" title="The queue could not be loaded">
          {error}
        </Alert>
      ) : null}

      {ready && !error && empty ? (
        <EmptyState
          icon={view === "queue" ? Inbox : ClipboardCheck}
          title={
            view === "queue"
              ? "Nothing awaiting review"
              : view === "rejected"
                ? "No rejected submissions"
                : view === "suspended"
                  ? "No suspended plugins"
                  : "No published plugins yet"
          }
          description={
            view === "queue"
              ? "Submissions appear here as soon as a developer sends one."
              : "This list fills up as maintainers make decisions."
          }
        />
      ) : null}

      {ready && !error && !empty ? (
        <TableShell>
          <thead>
            <tr>
              <Th>{view === "queue" || view === "rejected" ? "Submission" : "Plugin"}</Th>
              <Th>Status</Th>
              <Th>{view === "queue" || view === "rejected" ? "Inspection" : "Installs"}</Th>
              <Th>{view === "queue" || view === "rejected" ? "Commit / submitted" : "Updated"}</Th>
              <Th className="text-right">Action</Th>
            </tr>
          </thead>
          <tbody>
            {view === "queue" || view === "rejected" ? (
              <SubmissionRows submissions={submissions} actionLabel={view === "queue" ? "Review" : "View"} />
            ) : (
              <PluginRows plugins={plugins} />
            )}
          </tbody>
        </TableShell>
      ) : null}
    </div>
  );
}
