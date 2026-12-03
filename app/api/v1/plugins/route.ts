import type { NextRequest } from "next/server";
import {
  API_VERSION,
  baseUrl,
  enforceRateLimit,
  ok,
  paginationParams,
  preflight,
  runApi,
} from "@/lib/api/http";
import { serializePlugin } from "@/lib/api/serialize";
import { isSortOption } from "@/lib/constants";
import { badRequest } from "@/lib/errors";
import { listPublishedPlugins } from "@/lib/plugins/repository";

export async function GET(request: NextRequest) {
  return runApi(request, async () => {
    enforceRateLimit(request, { name: "plugins.list", limit: 120, windowMs: 60_000 });

    const params = request.nextUrl.searchParams;
    const sortParam = params.get("sort") ?? "recent";
    if (!isSortOption(sortParam)) {
      throw badRequest("sort must be one of: trending, downloads, recent, name.", "invalid_sort");
    }

    const { page, limit } = paginationParams(request);
    const q = (params.get("q") ?? "").trim().slice(0, 100);
    const result = await listPublishedPlugins({ q, sort: sortParam, page, limit });
    const base = baseUrl(request);

    return ok(request, {
      data: result.items.map((plugin) => serializePlugin(plugin, base)),
      pagination: {
        page: result.page,
        limit: result.limit,
        total: result.total,
        hasMore: result.hasMore,
      },
      meta: { version: API_VERSION, generatedAt: new Date().toISOString() },
    });
  });
}

export function OPTIONS(request: NextRequest) {
  return preflight(request);
}
