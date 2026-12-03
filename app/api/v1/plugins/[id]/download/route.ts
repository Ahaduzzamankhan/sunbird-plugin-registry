import { NextResponse, type NextRequest } from "next/server";
import { enforceRateLimit, getClientIp, preflight, runApi } from "@/lib/api/http";
import { AppError } from "@/lib/errors";
import { recordInstall } from "@/lib/plugins/downloads";
import { hashIp } from "@/lib/security";

const ALLOWED_REDIRECT_HOSTS = new Set(["raw.githubusercontent.com", "gist.githubusercontent.com"]);

function normalizeSource(value: string | null): string {
  const source = (value ?? "").trim().toLowerCase();
  return /^[a-z][a-z0-9_-]{0,20}$/.test(source) ? source : "web";
}

export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  return runApi(request, async () => {
    enforceRateLimit(request, { name: "plugins.download", limit: 30, windowMs: 60_000 });
    const { id } = await context.params;

    const source = normalizeSource(request.nextUrl.searchParams.get("source"));
    // Only a salted hash of the client address is stored, for deduplication.
    const ipHash = hashIp(getClientIp(request));

    const { plugin } = await recordInstall({ pluginId: id, source, ipHash });

    let target: URL;
    try {
      target = new URL(plugin.downloadUrl);
    } catch {
      throw new AppError(502, "invalid_artifact_url", "The stored artifact URL is invalid.");
    }
    if (target.protocol !== "https:" || !ALLOWED_REDIRECT_HOSTS.has(target.hostname)) {
      throw new AppError(502, "invalid_artifact_url", "The stored artifact URL is not a GitHub host.");
    }

    const response = NextResponse.redirect(target.toString(), 302);
    response.headers.set("Cache-Control", "no-store");
    response.headers.set("X-Plugin-Version", plugin.version);
    response.headers.set("X-Plugin-Commit", plugin.commitSha);
    response.headers.set("X-Checksum-SHA256", plugin.checksum.replace(/^sha256:/, ""));
    return response;
  });
}

export function OPTIONS(request: NextRequest) {
  return preflight(request);
}
