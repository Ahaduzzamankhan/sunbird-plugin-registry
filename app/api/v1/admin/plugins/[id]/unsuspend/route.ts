import type { NextRequest } from "next/server";
import { requireApiMaintainer } from "@/lib/api/auth";
import { enforceRateLimit, ok, preflight, runApi } from "@/lib/api/http";
import { unsuspendPlugin } from "@/lib/plugins/review";

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  return runApi(request, async () => {
    const reviewer = await requireApiMaintainer(request);
    enforceRateLimit(request, { name: "plugins.unsuspend", limit: 60, windowMs: 60_000 });
    const { id } = await context.params;

    const plugin = await unsuspendPlugin({ pluginId: id, reviewer });
    return ok(request, { data: { id: plugin.id, status: plugin.status } });
  });
}

export function OPTIONS(request: NextRequest) {
  return preflight(request);
}
