"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Loader2, RotateCcw, Star, StarOff, TriangleAlert } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/field";
import { Panel, PanelHeader } from "@/components/ui/panel";
import type { PluginStatus } from "@/lib/types";

export function PluginAdminActions({
  pluginId,
  status,
  featured,
}: {
  pluginId: string;
  status: PluginStatus;
  featured: boolean;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [mode, setMode] = useState<"suspend" | "restore" | null>(null);
  const [reason, setReason] = useState("");

  async function call(path: string, body?: Record<string, unknown>) {
    setPending(true);
    setError(null);
    setDone(null);
    try {
      const response = await fetch(`/api/v1/admin/plugins/${pluginId}/${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body ?? {}),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        setError(payload?.error?.message ?? "The action failed.");
        return false;
      }
      setMode(null);
      setReason("");
      router.refresh();
      return true;
    } catch {
      setError("The request failed. Try again.");
      return false;
    } finally {
      setPending(false);
    }
  }

  return (
    <Panel>
      <PanelHeader title="Maintainer actions" />
      <div className="space-y-3 p-4">
        {done ? <Alert tone="success">{done}</Alert> : null}
        {error ? <Alert tone="error">{error}</Alert> : null}

        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="outlined"
            disabled={pending || status !== "published"}
            onClick={async () => {
              const okResult = await call("feature", { featured: !featured });
              if (okResult) setDone(featured ? "Removed from featured." : "Added to featured.");
            }}
          >
            {featured ? <StarOff aria-hidden="true" className="size-4" /> : <Star aria-hidden="true" className="size-4" />}
            {featured ? "Unfeature" : "Feature"}
          </Button>

          {status === "published" ? (
            <Button size="sm" variant="outlined" onClick={() => setMode("suspend")} disabled={pending}>
              <TriangleAlert aria-hidden="true" className="size-4" />
              Suspend
            </Button>
          ) : null}

          {status === "suspended" ? (
            <Button size="sm" variant="outlined" onClick={() => setMode("restore")} disabled={pending}>
              <RotateCcw aria-hidden="true" className="size-4" />
              Restore
            </Button>
          ) : null}
        </div>

        {mode === "suspend" ? (
          <div className="space-y-2 border-t border-outline-variant pt-3">
            <p className="text-sm font-medium">Suspend {pluginId}</p>
            <p className="text-xs text-on-surface-variant">
              The plugin disappears from the catalog and API immediately. Its data is kept.
            </p>
            <Textarea
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              maxLength={1000}
              placeholder="Reason shown in the admin history"
              aria-label="Suspension reason"
            />
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="destructive"
                disabled={pending || reason.trim().length < 3}
                onClick={async () => {
                  const okResult = await call("suspend", { reason: reason.trim() });
                  if (okResult) setDone("Plugin suspended.");
                }}
              >
                {pending ? <Loader2 aria-hidden="true" className="size-4 animate-spin" /> : null}
                Suspend plugin
              </Button>
              <Button size="sm" variant="text" onClick={() => setMode(null)} disabled={pending}>
                Cancel
              </Button>
            </div>
          </div>
        ) : null}

        {mode === "restore" ? (
          <div className="space-y-2 border-t border-outline-variant pt-3">
            <p className="text-sm font-medium">Restore to the catalog</p>
            <p className="text-xs text-on-surface-variant">
              The approved version becomes publicly available again.
            </p>
            <div className="flex gap-2">
              <Button
                size="sm"
                disabled={pending}
                onClick={async () => {
                  const okResult = await call("unsuspend");
                  if (okResult) setDone("Plugin restored.");
                }}
              >
                {pending ? <Loader2 aria-hidden="true" className="size-4 animate-spin" /> : null}
                Restore plugin
              </Button>
              <Button size="sm" variant="text" onClick={() => setMode(null)} disabled={pending}>
                Cancel
              </Button>
            </div>
          </div>
        ) : null}
      </div>
    </Panel>
  );
}
