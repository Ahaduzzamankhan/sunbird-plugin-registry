import type { NextRequest } from "next/server";
import { requireApiUser } from "@/lib/api/auth";
import { enforceRateLimit, ok, preflight, readJsonBody, runApi } from "@/lib/api/http";
import { serializeSubmission } from "@/lib/api/serialize";
import { createSubmission } from "@/lib/submissions/create";

export async function POST(request: NextRequest) {
  return runApi(request, async () => {
    const user = await requireApiUser(request);
    enforceRateLimit(request, { name: "submissions.create", limit: 10, windowMs: 60 * 60 * 1000 });
    enforceRateLimit(request, { name: `submissions.create.user.${user.uid}`, limit: 10, windowMs: 60 * 60 * 1000 });

    const body = await readJsonBody(request);
    const result = await createSubmission(user, body);

    return ok(request, { data: serializeSubmission(result.submission) }, 201);
  });
}

export function OPTIONS(request: NextRequest) {
  return preflight(request);
}
