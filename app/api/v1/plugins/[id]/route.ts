import type { NextRequest } from "next/server";
import { API_VERSION, baseUrl, enforceRateLimit, ok, preflight, runApi } from "@/lib/api/http";
import { serializePlugin } from "@/lib/api/serialize";
import { notFound } from "@/lib/errors";
import { getPlugin } from "@/lib/plugins/repository";

export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  return runApi(request, async () => {
    enforceRateLimit(request, { name: "plugins.get", limit: 120, windowMs: 60_000 });
    const { id } = await context.params;

    const plugin = await getPlugin(id);
    if (!plugin || plugin.status !== "published") throw notFound("Plugin not found.");

    return ok(request, {
      data: serializePlugin(plugin, baseUrl(request)),
      meta: { version: API_VERSION, generatedAt: new Date().toISOString() },
    });
  });
}

export function OPTIONS(request: NextRequest) {
  return preflight(request);
}
