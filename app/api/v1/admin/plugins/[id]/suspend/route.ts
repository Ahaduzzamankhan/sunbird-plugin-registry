import type { NextRequest } from "next/server";
import { requireApiMaintainer } from "@/lib/api/auth";
import { enforceRateLimit, ok, preflight, readJsonBody, runApi } from "@/lib/api/http";
import { badRequest } from "@/lib/errors";
import { suspendPlugin } from "@/lib/plugins/review";

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  return runApi(request, async () => {
    const reviewer = await requireApiMaintainer(request);
    enforceRateLimit(request, { name: "plugins.suspend", limit: 60, windowMs: 60_000 });
    const { id } = await context.params;

    const body = await readJsonBody(request);
    if (typeof body.reason !== "string" || body.reason.trim().length < 3) {
      throw badRequest("A suspension reason is required.", "reason_required");
    }

    const plugin = await suspendPlugin({ pluginId: id, reviewer, reason: body.reason });
    return ok(request, { data: { id: plugin.id, status: plugin.status } });
  });
}

export function OPTIONS(request: NextRequest) {
  return preflight(request);
}
