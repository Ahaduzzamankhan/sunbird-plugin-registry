"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Loader2, Send, ShieldCheck } from "lucide-react";
import { GithubAuthProvider, reauthenticateWithPopup } from "firebase/auth";
import { GithubMark } from "./icons/github-mark";
import type { ValidationCheck } from "@/lib/types";
import { createGithubProvider, getAuthClient } from "@/lib/firebase/client";
import { Alert } from "./ui/alert";
import { Button, buttonClasses } from "./ui/button";
import { Field, Input, Textarea } from "./ui/field";
import { Panel, PanelHeader } from "./ui/panel";
import { ValidationList } from "./validation-list";

interface FormValues {
  name: string;
  description: string;
  repository: string;
  version: string;
  screenshotUrl: string;
  additionalInfo: string;
}

interface SubmissionResult {
  id: string;
  name: string;
  checks: ValidationCheck[];
}

const EMPTY: FormValues = {
  name: "",
  description: "",
  repository: "",
  version: "",
  screenshotUrl: "",
  additionalInfo: "",
};

function friendlyAccessError(error: unknown): string {
  const code = typeof error === "object" && error && "code" in error ? String((error as { code: unknown }).code) : "";
  if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") {
    return "The GitHub window was closed before verification finished.";
  }
  if (code === "auth/popup-blocked") {
    return "The browser blocked the GitHub window. Allow pop-ups and try again.";
  }
  return (error as Error)?.message || "GitHub access could not be verified.";
}

export function SubmissionForm({
  username,
  appInstallUrl,
}: {
  username: string;
  appInstallUrl: string | null;
}) {
  const router = useRouter();
  const [values, setValues] = useState<FormValues>(EMPTY);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [checks, setChecks] = useState<ValidationCheck[] | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<SubmissionResult | null>(null);

  const [githubToken, setGithubToken] = useState("");
  const [accessState, setAccessState] = useState<"idle" | "working" | "verified">("idle");
  const [accessError, setAccessError] = useState<string | null>(null);

  function update(field: keyof FormValues, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
    if (fieldErrors[field]) {
      setFieldErrors((current) => {
        const next = { ...current };
        delete next[field];
        return next;
      });
    }
  }

  async function verifyAccess() {
    setAccessState("working");
    setAccessError(null);
    try {
      const auth = getAuthClient();
      if (!auth.currentUser) throw new Error("Sign in again, then verify repository access.");
      const result = await reauthenticateWithPopup(auth.currentUser, createGithubProvider());
      const credential = GithubAuthProvider.credentialFromResult(result);
      if (!credential?.accessToken) throw new Error("GitHub did not return an access token.");

      setGithubToken(credential.accessToken);

      // Keep the session identity in sync with the GitHub account that verified.
      await fetch("/api/auth/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          idToken: await result.user.getIdToken(),
          githubAccessToken: credential.accessToken,
        }),
      });

      setAccessState("verified");
    } catch (error) {
      setAccessState("idle");
      setAccessError(friendlyAccessError(error));
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;

    setSubmitting(true);
    setGeneralError(null);
    setChecks(null);
    setFieldErrors({});

    try {
      const response = await fetch("/api/v1/submissions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: values.name,
          description: values.description,
          repository: values.repository,
          version: values.version || undefined,
          screenshotUrl: values.screenshotUrl || undefined,
          additionalInfo: values.additionalInfo || undefined,
          githubAccessToken: githubToken || undefined,
        }),
      });

      const payload = await response.json().catch(() => null);

      if (!response.ok) {
        const error = payload?.error;
        const fields = error?.details?.fields;
        if (Array.isArray(fields)) {
          const next: Record<string, string> = {};
          for (const entry of fields) {
            if (entry && typeof entry.field === "string" && typeof entry.message === "string") {
              next[entry.field] = entry.message;
            }
          }
          setFieldErrors(next);
        }
        if (Array.isArray(error?.details?.checks)) {
          setChecks(error.details.checks as ValidationCheck[]);
        }
        setGeneralError(error?.message ?? "The submission could not be created.");
        return;
      }

      setResult({
        id: payload.data.id,
        name: payload.data.name,
        checks: payload.data.validation?.checks ?? [],
      });
      setValues(EMPTY);
      setGithubToken("");
      setAccessState("idle");
      router.refresh();
    } catch {
      setGeneralError("The request failed. Check your connection and try again.");
    } finally {
      setSubmitting(false);
    }
  }

  if (result) {
    return (
      <Panel>
        <PanelHeader title="Submitted for review" />
        <div className="space-y-4 p-4 sm:p-5">
          <Alert tone="success" title={`${result.name} is in the review queue`}>
            A Sunbird maintainer will review commit-pinned artifact and decide. You can follow the
            status in your submissions.
          </Alert>

          <div className="rounded-sm bg-surface-2 px-3 py-2 text-xs">
            <span className="text-on-surface-variant">Submission</span>{" "}
            <code className="text-on-surface">{result.id}</code>
          </div>

          {result.checks.length > 0 ? (
            <div>
              <p className="mb-2 text-sm font-medium">Inspection results</p>
              <ValidationList checks={result.checks} />
            </div>
          ) : null}

          <div className="flex flex-wrap gap-2">
            <Link href="/dashboard" className={buttonClasses("filled", "sm")}>
              View my submissions
            </Link>
            <Button variant="outlined" size="sm" onClick={() => setResult(null)}>
              Submit another
            </Button>
          </div>
        </div>
      </Panel>
    );
  }

  return (
    <div className="space-y-6">
      <Panel>
        <PanelHeader title="Before you submit" />
        <div className="space-y-3 p-4 text-sm text-on-surface-variant sm:p-5">
          <ul className="space-y-1.5">
            <li>Compiled JavaScript committed to dist/plugin.js, or a path declared in a manifest.</li>
            <li>An optional sunbird.plugin.json with name, version, entry and permissions.</li>
            <li>The repository must be public and owned by your GitHub account, or have the Sunbird GitHub App installed.</li>
          </ul>
          <pre className="overflow-x-auto rounded-sm bg-surface-2 p-3 text-[11px] leading-relaxed text-on-surface">
{`plugin-repository/
├── dist/
│   └── plugin.js
├── package.json
└── sunbird.plugin.json`}
          </pre>
          <p className="text-xs">
            The registry never builds plugins and never runs repository code. TypeScript sources are
            not accepted as artifacts.
          </p>
        </div>
      </Panel>

      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        {generalError ? <Alert tone="error">{generalError}</Alert> : null}

        {checks && checks.length > 0 ? (
          <Panel className="border-error/30">
            <PanelHeader title="Repository inspection" description="Fix these before resubmitting." />
            <div className="p-4">
              <ValidationList checks={checks} />
            </div>
          </Panel>
        ) : null}

        <Field
          label="Plugin name"
          htmlFor="name"
          error={fieldErrors.name}
          hint="Shown in the catalog. 3–60 characters."
        >
          <Input
            id="name"
            name="name"
            value={values.name}
            onChange={(event) => update("name", event.target.value)}
            placeholder="Clear URLs"
            maxLength={60}
            required
            aria-invalid={Boolean(fieldErrors.name)}
            aria-describedby={fieldErrors.name ? "name-error" : "name-hint"}
          />
        </Field>

        <Field
          label="Description"
          htmlFor="description"
          error={fieldErrors.description}
          hint={`${values.description.length}/500 characters. Say what the plugin does.`}
        >
          <Textarea
            id="description"
            name="description"
            value={values.description}
            onChange={(event) => update("description", event.target.value)}
            placeholder="Removes tracking parameters from links you send and receive."
            maxLength={500}
            required
            aria-invalid={Boolean(fieldErrors.description)}
          />
        </Field>

        <Field
          label="GitHub repository"
          htmlFor="repository"
          error={fieldErrors.repository}
          hint="Repository root or public gist. https://github.com/owner/repo"
        >
          <Input
            id="repository"
            name="repository"
            type="url"
            inputMode="url"
            value={values.repository}
            onChange={(event) => update("repository", event.target.value)}
            placeholder={`https://github.com/${username}/my-plugin`}
            required
            aria-invalid={Boolean(fieldErrors.repository)}
          />
        </Field>

        <div className="grid gap-5 sm:grid-cols-2">
          <Field
            label="Version"
            htmlFor="version"
            optional
            error={fieldErrors.version}
            hint="Defaults to the manifest or package.json."
          >
            <Input
              id="version"
              name="version"
              value={values.version}
              onChange={(event) => update("version", event.target.value)}
              placeholder="1.2.3"
              maxLength={40}
            />
          </Field>

          <Field
            label="Screenshot URL"
            htmlFor="screenshotUrl"
            optional
            error={fieldErrors.screenshotUrl}
            hint="Direct https image link."
          >
            <Input
              id="screenshotUrl"
              name="screenshotUrl"
              type="url"
              value={values.screenshotUrl}
              onChange={(event) => update("screenshotUrl", event.target.value)}
              placeholder="https://…/screenshot.png"
            />
          </Field>
        </div>

        <Field
          label="Additional information"
          htmlFor="additionalInfo"
          optional
          error={fieldErrors.additionalInfo}
          hint={`${values.additionalInfo.length}/2000 characters. Permissions, limitations, anything a reviewer should know.`}
        >
          <Textarea
            id="additionalInfo"
            name="additionalInfo"
            value={values.additionalInfo}
            onChange={(event) => update("additionalInfo", event.target.value)}
            maxLength={2000}
          />
        </Field>

        <div className="rounded-sm border border-outline-variant bg-surface-2/60 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <p className="flex items-center gap-1.5 text-sm font-medium">
                <ShieldCheck aria-hidden="true" className="size-4 text-primary" />
                Repository access
              </p>
              <p className="text-xs text-on-surface-variant">
                Verify with GitHub if the repository belongs to an organization.
              </p>
            </div>
            {accessState === "verified" ? (
              <span className="text-xs font-medium text-success">Verified</span>
            ) : (
              <Button variant="outlined" size="sm" onClick={verifyAccess} disabled={accessState === "working"}>
                {accessState === "working" ? (
                  <Loader2 aria-hidden="true" className="size-3.5 animate-spin" />
                ) : (
                  <GithubMark className="size-3.5" />
                )}
                Verify access
              </Button>
            )}
          </div>
          {accessError ? <p className="mt-2 text-xs text-error">{accessError}</p> : null}
          {appInstallUrl && accessState !== "verified" ? (
            <p className="mt-2 text-xs text-on-surface-variant">
              You can also{" "}
              <a href={appInstallUrl} target="_blank" rel="noreferrer noopener" className="text-primary underline">
                install the Sunbird GitHub App
              </a>{" "}
              on the repository.
            </p>
          ) : null}
        </div>

        <div className="flex items-center justify-between gap-3">
          <p className="text-xs text-on-surface-variant">
            Submitting records the reviewed commit and checksum.
          </p>
          <Button type="submit" disabled={submitting}>
            {submitting ? (
              <Loader2 aria-hidden="true" className="size-4 animate-spin" />
            ) : (
              <Send aria-hidden="true" className="size-4" />
            )}
            {submitting ? "Inspecting repository" : "Submit for review"}
          </Button>
        </div>
      </form>
    </div>
  );
}
