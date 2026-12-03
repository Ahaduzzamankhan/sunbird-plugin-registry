import type { NextRequest } from "next/server";
import { API_VERSION, baseUrl, enforceRateLimit, ok, paginationParams, preflight, runApi } from "@/lib/api/http";
import { serializePlugin } from "@/lib/api/serialize";
import { TRENDING_PERIOD_DAYS } from "@/lib/constants";
import { listPublishedPlugins } from "@/lib/plugins/repository";

export async function GET(request: NextRequest) {
  return runApi(request, async () => {
    enforceRateLimit(request, { name: "plugins.trending", limit: 120, windowMs: 60_000 });
    const { page, limit } = paginationParams(request, { page: 1, limit: 10 });
    const result = await listPublishedPlugins({ sort: "trending", page, limit });
    const base = baseUrl(request);

    return ok(request, {
      data: result.items.map((plugin) => serializePlugin(plugin, base)),
      pagination: { page: result.page, limit: result.limit, total: result.total, hasMore: result.hasMore },
      meta: {
        version: API_VERSION,
        generatedAt: new Date().toISOString(),
        window: { days: TRENDING_PERIOD_DAYS, metric: "recorded_installs" },
      },
    });
  });
}

export function OPTIONS(request: NextRequest) {
  return preflight(request);
}
