"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Check, Loader2, PencilLine, X } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/field";
import { Panel, PanelHeader } from "@/components/ui/panel";
import { shortSha } from "@/lib/utils";

type Action = "approve" | "reject" | "changes";

const COPY: Record<Action, { title: string; description: string; confirm: string; endpoint: string }> = {
  approve: {
    title: "Approve and publish",
    description: "One approval publishes the plugin at the pinned commit.",
    confirm: "Approve and publish",
    endpoint: "approve",
  },
  changes: {
    title: "Request changes",
    description: "The developer can fix the repository and submit a new version.",
    confirm: "Send request",
    endpoint: "request-changes",
  },
  reject: {
    title: "Reject submission",
    description: "The submission is closed. A new submission is required to try again.",
    confirm: "Reject",
    endpoint: "reject",
  },
};

export function ReviewActions({ submissionId, commit }: { submissionId: string; commit: string }) {
  const router = useRouter();
  const [action, setAction] = useState<Action | null>(null);
  const [reason, setReason] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  async function submit() {
    if (!action) return;
    if (action !== "approve" && reason.trim().length < 3) {
      setError("Add a short reason for the developer.");
      return;
    }

    setPending(true);
    setError(null);

    try {
      const response = await fetch(`/api/v1/submissions/${submissionId}/${COPY[action].endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(action === "approve" ? { note: reason.trim() || undefined } : { reason: reason.trim() }),
      });
      const payload = await response.json().catch(() => null);

      if (!response.ok) {
        setError(payload?.error?.message ?? "The decision could not be recorded.");
        return;
      }

      setDone(
        action === "approve"
          ? "Approved and published."
          : action === "changes"
            ? "Changes requested."
            : "Submission rejected.",
      );
      setAction(null);
      setReason("");
      router.refresh();
    } catch {
      setError("The request failed. Try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <Panel>
      <PanelHeader title="Review" description={`Commit ${shortSha(commit, 10)}`} />
      <div className="space-y-3 p-4">
        {done ? <Alert tone="success">{done}</Alert> : null}
        {error ? <Alert tone="error">{error}</Alert> : null}

        {!action ? (
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => setAction("approve")}>
              <Check aria-hidden="true" className="size-4" />
              Approve
            </Button>
            <Button size="sm" variant="outlined" onClick={() => setAction("changes")}>
              <PencilLine aria-hidden="true" className="size-4" />
              Request changes
            </Button>
            <Button size="sm" variant="outlined" onClick={() => setAction("reject")}>
              <X aria-hidden="true" className="size-4" />
              Reject
            </Button>
          </div>
        ) : (
          <div className="space-y-3">
            <div>
              <p className="text-sm font-medium">{COPY[action].title}</p>
              <p className="text-xs text-on-surface-variant">{COPY[action].description}</p>
            </div>
            <Textarea
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              maxLength={1000}
              placeholder={
                action === "approve" ? "Optional note for the record" : "What should the developer change?"
              }
              aria-label={action === "approve" ? "Approval note" : "Reason"}
            />
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant={action === "reject" ? "destructive" : "filled"}
                onClick={submit}
                disabled={pending}
              >
                {pending ? <Loader2 aria-hidden="true" className="size-4 animate-spin" /> : null}
                {COPY[action].confirm}
              </Button>
              <Button
                size="sm"
                variant="text"
                onClick={() => {
                  setAction(null);
                  setReason("");
                  setError(null);
                }}
                disabled={pending}
              >
                Cancel
              </Button>
            </div>
          </div>
        )}
      </div>
    </Panel>
  );
}
