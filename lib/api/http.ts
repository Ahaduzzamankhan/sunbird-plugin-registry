import { NextResponse, type NextRequest } from "next/server";
import { API_ALLOWED_ORIGINS, APP_ORIGIN } from "@/lib/config";
import { AppError, rateLimited } from "@/lib/errors";
import { FirebaseConfigurationError } from "@/lib/firebase/admin";
import { GitHubError } from "@/lib/github/client";
import { requestId as newRequestId } from "@/lib/security";
import { rateLimit, retryAfterSeconds } from "./rate-limit";

export const API_VERSION = "v1";

export function corsHeaders(request: NextRequest): Record<string, string> {
  const origin = request.headers.get("origin");
  if (!origin) return {};

  if (API_ALLOWED_ORIGINS.includes(origin)) {
    return {
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Authorization, Content-Type",
      "Access-Control-Max-Age": "600",
      Vary: "Origin",
    };
  }
  return { Vary: "Origin" };
}

export function preflight(request: NextRequest): NextResponse {
  return new NextResponse(null, { status: 204, headers: corsHeaders(request) });
}

export function ok(request: NextRequest, data: unknown, status = 200, headers: Record<string, string> = {}): NextResponse {
  return NextResponse.json(data, {
    status,
    headers: { ...corsHeaders(request), "Cache-Control": "no-store", ...headers },
  });
}

/**
 * The origin the browser actually used. Vercel terminates TLS and forwards the
 * original protocol and host, so those headers are authoritative; falling back
 * to `nextUrl.origin` keeps local development and plain Node hosts working.
 */
export function requestOrigin(request: NextRequest): string {
  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const host = forwardedHost || request.headers.get("host") || request.nextUrl.host;
  const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const protocol = forwardedProto || request.nextUrl.protocol.replace(/:$/, "") || "https";
  if (!host) return request.nextUrl.origin.replace(/\/+$/, "");
  return `${protocol}://${host}`.replace(/\/+$/, "");
}

/**
 * Canonical origin for absolute links. `APP_ORIGIN` wins when set; otherwise the
 * current request origin is used, which is the correct default on Vercel.
 */
export function baseUrl(request: NextRequest): string {
  return (APP_ORIGIN || requestOrigin(request)).replace(/\/+$/, "");
}

export function getClientIp(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-for");
  const candidate = forwarded?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "";
  return candidate.slice(0, 64) || "unknown";
}

export function enforceRateLimit(
  request: NextRequest,
  options: { name: string; limit: number; windowMs: number },
): void {
  const ip = getClientIp(request);
  const result = rateLimit(`${options.name}:${ip}`, options.limit, options.windowMs);
  if (!result.ok) throw rateLimited(retryAfterSeconds(result));
}

export async function readJsonBody(request: NextRequest): Promise<Record<string, unknown>> {
  try {
    const body = await request.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) return {};
    return body as Record<string, unknown>;
  } catch {
    return {};
  }
}

export function paginationParams(request: NextRequest, defaults = { page: 1, limit: 20 }) {
  const params = request.nextUrl.searchParams;
  const page = Math.max(1, Number.parseInt(params.get("page") ?? "", 10) || defaults.page);
  const limit = Math.min(50, Math.max(1, Number.parseInt(params.get("limit") ?? "", 10) || defaults.limit));
  return { page, limit };
}

function errorBody(code: string, message: string, requestId: string, details?: unknown) {
  return { error: details === undefined ? { code, message, requestId } : { code, message, requestId, details } };
}

function mapError(error: unknown): {
  status: number;
  code: string;
  message: string;
  headers: Record<string, string>;
  details?: unknown;
} {
  if (error instanceof AppError) {
    return {
      status: error.status,
      code: error.code,
      message: error.message,
      headers: error.headers,
      details: error.details,
    };
  }
  if (error instanceof FirebaseConfigurationError) {
    return {
      status: 503,
      code: "configuration_error",
      message: "The registry server is not configured. Firebase Admin credentials are missing.",
      headers: {},
    };
  }
  if (error instanceof GitHubError) {
    if (error.code === "rate_limited") {
      const retryAfter = error.resetAt
        ? Math.max(1, Math.ceil((error.resetAt.getTime() - Date.now()) / 1000))
        : 60;
      return {
        status: 429,
        code: "github_rate_limited",
        message: "GitHub rate limit reached. Try again shortly.",
        headers: { "Retry-After": String(Math.min(retryAfter, 3600)) },
      };
    }
    if (error.code === "app_configuration") {
      return { status: 503, code: "github_app_unconfigured", message: error.message, headers: {} };
    }
    if (error.code === "too_large") {
      return { status: 413, code: "artifact_too_large", message: error.message, headers: {} };
    }
    if (error.code === "not_found") {
      return { status: 404, code: "not_found", message: error.message, headers: {} };
    }
    return { status: 502, code: "github_error", message: error.message, headers: {} };
  }
  return { status: 500, code: "internal_error", message: "Something went wrong on the server.", headers: {} };
}

/** Runs a route body, adding request ids, CORS and stable error shapes. */
export async function runApi(request: NextRequest, handler: () => Promise<NextResponse>): Promise<NextResponse> {
  const requestId = newRequestId();
  try {
    const response = await handler();
    response.headers.set("x-request-id", requestId);
    return response;
  } catch (error) {
    const mapped = mapError(error);
    if (mapped.status >= 500) {
      console.error(`[api:${requestId}]`, error);
    }
    return NextResponse.json(errorBody(mapped.code, mapped.message, requestId, mapped.details), {
      status: mapped.status,
      headers: {
        ...corsHeaders(request),
        ...mapped.headers,
        "Cache-Control": "no-store",
        "x-request-id": requestId,
      },
    });
  }
}
