import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * Liveness probe with no project imports. If this fails while /api/health fails
 * too, the problem is in the deployment runtime rather than in registry code.
 */
export function GET() {
  return NextResponse.json(
    { ok: true, node: process.version },
    { headers: { "Cache-Control": "no-store" } },
  );
}
