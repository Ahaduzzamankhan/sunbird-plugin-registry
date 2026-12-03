import { NextResponse } from "next/server";
import { missingOAuthConfig } from "@/lib/auth/github-oauth";
import { GITHUB_APP_CONFIGURED, MAINTAINERS_CONFIGURED } from "@/lib/config";
import { firebaseConfigurationProblem, isAdminConfigured } from "@/lib/firebase/admin";

export const dynamic = "force-dynamic";

/**
 * Deployment diagnostics. It reports whether configuration is present and names
 * missing variables, but never returns a secret value.
 */
export function GET() {
  const firebaseReady = isAdminConfigured();
  const oauthMissing = missingOAuthConfig();

  return NextResponse.json(
    {
      ok: firebaseReady && oauthMissing.length === 0 && GITHUB_APP_CONFIGURED,
      firebase: firebaseReady ? "configured" : (firebaseConfigurationProblem() ?? "not configured"),
      githubApp: GITHUB_APP_CONFIGURED ? "configured" : "not configured",
      githubOAuth: oauthMissing.length === 0 ? "configured" : `missing: ${oauthMissing.join(", ")}`,
      maintainers: MAINTAINERS_CONFIGURED ? "configured" : "not configured",
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
