import type { NextRequest } from "next/server";
import { requireApiMaintainer } from "@/lib/api/auth";
import { enforceRateLimit, ok, preflight, readJsonBody, runApi } from "@/lib/api/http";
import { serializeSubmission } from "@/lib/api/serialize";
import { approveSubmission } from "@/lib/plugins/review";

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  return runApi(request, async () => {
    const reviewer = await requireApiMaintainer(request);
    enforceRateLimit(request, { name: "submissions.approve", limit: 60, windowMs: 60_000 });
    const { id } = await context.params;

    const body = await readJsonBody(request);
    const note = typeof body.note === "string" ? body.note : undefined;
    const outcome = await approveSubmission({ submissionId: id, reviewer, note });

    return ok(request, {
      data: {
        submission: serializeSubmission(outcome.submission),
        pluginId: outcome.plugin.id,
        publishedAt: outcome.plugin.publishedAt ? outcome.plugin.publishedAt.toISOString() : null,
        commit: outcome.plugin.commitSha,
      },
    });
  });
}

export function OPTIONS(request: NextRequest) {
  return preflight(request);
}
