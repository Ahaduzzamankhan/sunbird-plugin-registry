import type { NextRequest } from "next/server";
import { API_VERSION, baseUrl, enforceRateLimit, ok, paginationParams, preflight, runApi } from "@/lib/api/http";
import { serializePlugin } from "@/lib/api/serialize";
import { listPublishedPlugins } from "@/lib/plugins/repository";

export async function GET(request: NextRequest) {
  return runApi(request, async () => {
    enforceRateLimit(request, { name: "plugins.popular", limit: 120, windowMs: 60_000 });
    const { page, limit } = paginationParams(request, { page: 1, limit: 10 });
    const result = await listPublishedPlugins({ sort: "downloads", page, limit });
    const base = baseUrl(request);

    return ok(request, {
      data: result.items.map((plugin) => serializePlugin(plugin, base)),
      pagination: { page: result.page, limit: result.limit, total: result.total, hasMore: result.hasMore },
      meta: { version: API_VERSION, generatedAt: new Date().toISOString(), sort: "downloads" },
    });
  });
}

export function OPTIONS(request: NextRequest) {
  return preflight(request);
}
