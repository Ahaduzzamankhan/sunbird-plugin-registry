import type { NextRequest } from "next/server";
import { requireApiUser } from "@/lib/api/auth";
import { API_VERSION, enforceRateLimit, ok, preflight, runApi } from "@/lib/api/http";
import { serializeSubmission } from "@/lib/api/serialize";
import { forbidden, notFound } from "@/lib/errors";
import { getSubmission } from "@/lib/plugins/repository";

export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  return runApi(request, async () => {
    const user = await requireApiUser(request);
    enforceRateLimit(request, { name: "submissions.get", limit: 120, windowMs: 60_000 });
    const { id } = await context.params;

    const submission = await getSubmission(id);
    if (!submission) throw notFound("Submission not found.");
    if (submission.submitterUid !== user.uid && !user.isMaintainer) {
      throw forbidden("This submission belongs to another account.");
    }

    return ok(request, {
      data: serializeSubmission(submission),
      meta: { version: API_VERSION, generatedAt: new Date().toISOString() },
    });
  });
}

export function OPTIONS(request: NextRequest) {
  return preflight(request);
}
