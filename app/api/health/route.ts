import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * Deployment diagnostics. It reports whether configuration is present and names
 * missing variables, but never returns a secret value.
 *
 * Everything is imported lazily and every stage is guarded so a broken module
 * reports a message here instead of turning the whole deployment into a 500.
 */
export async function GET() {
  const report: Record<string, string | boolean> = {};
  let stage = "start";

  try {
    stage = "config";
    const config = await import("@/lib/config");
    report.githubApp = config.GITHUB_APP_CONFIGURED ? "configured" : "not configured";
    report.maintainers = config.MAINTAINERS_CONFIGURED ? "configured" : "not configured";
    report.appOrigin = config.APP_ORIGIN ? "configured" : "not configured";

    stage = "firebase";
    const admin = await import("@/lib/firebase/admin");
    const firebaseReady = admin.isAdminConfigured();
    report.firebase = firebaseReady
      ? "configured"
      : (admin.firebaseConfigurationProblem() ?? "not configured");

    stage = "oauth";
    const oauth = await import("@/lib/auth/github-oauth");
    const missing = oauth.missingOAuthConfig();
    report.githubOAuth = missing.length === 0 ? "configured" : `missing: ${missing.join(", ")}`;

    report.ok = firebaseReady && missing.length === 0 && config.GITHUB_APP_CONFIGURED;
  } catch (error) {
    report.ok = false;
    report.failedStage = stage;
    report.error = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
  }

  return NextResponse.json(report, {
    status: report.ok === true ? 200 : 503,
    headers: { "Cache-Control": "no-store" },
  });
}
