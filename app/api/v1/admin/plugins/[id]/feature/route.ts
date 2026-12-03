import type { NextRequest } from "next/server";
import { requireApiMaintainer } from "@/lib/api/auth";
import { enforceRateLimit, ok, preflight, readJsonBody, runApi } from "@/lib/api/http";
import { setPluginFeatured } from "@/lib/plugins/review";

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  return runApi(request, async () => {
    const reviewer = await requireApiMaintainer(request);
    enforceRateLimit(request, { name: "plugins.feature", limit: 60, windowMs: 60_000 });
    const { id } = await context.params;

    const body = await readJsonBody(request);
    const featured = typeof body.featured === "boolean" ? body.featured : true;

    const plugin = await setPluginFeatured({ pluginId: id, reviewer, featured });
    return ok(request, { data: { id: plugin.id, featured: plugin.featured } });
  });
}

export function OPTIONS(request: NextRequest) {
  return preflight(request);
}
