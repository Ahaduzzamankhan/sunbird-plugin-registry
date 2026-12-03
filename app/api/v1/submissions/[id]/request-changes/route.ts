import type { NextRequest } from "next/server";
import { requireApiMaintainer } from "@/lib/api/auth";
import { enforceRateLimit, ok, preflight, readJsonBody, runApi } from "@/lib/api/http";
import { serializeSubmission } from "@/lib/api/serialize";
import { badRequest } from "@/lib/errors";
import { requestChanges } from "@/lib/plugins/review";

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  return runApi(request, async () => {
    const reviewer = await requireApiMaintainer(request);
    enforceRateLimit(request, { name: "submissions.request_changes", limit: 60, windowMs: 60_000 });
    const { id } = await context.params;

    const body = await readJsonBody(request);
    if (typeof body.reason !== "string" || body.reason.trim().length < 3) {
      throw badRequest("Tell the developer what to change.", "reason_required");
    }

    const outcome = await requestChanges({ submissionId: id, reviewer, reason: body.reason });
    return ok(request, { data: { submission: serializeSubmission(outcome.submission) } });
  });
}

export function OPTIONS(request: NextRequest) {
  return preflight(request);
}
