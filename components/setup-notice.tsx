import { firebaseConfigurationProblem, isAdminConfigured } from "@/lib/firebase/admin";
import { GITHUB_APP_CONFIGURED, MAINTAINERS_CONFIGURED } from "@/lib/config";
import { Alert } from "./ui/alert";

/**
 * Shown instead of data when the deployment is missing server configuration.
 * It never fakes content: the registry simply cannot serve data yet.
 */
export function SetupNotice() {
  if (isAdminConfigured()) return null;

  return (
    <Alert tone="warning" title="Server configuration required">
      <p>
        {firebaseConfigurationProblem() ??
          "Firebase Admin credentials are missing."}{" "}
        Add <code className="text-xs">FIREBASE_PROJECT_ID</code>,{" "}
        <code className="text-xs">FIREBASE_CLIENT_EMAIL</code> and{" "}
        <code className="text-xs">FIREBASE_PRIVATE_KEY</code> to the deployment environment, then
        redeploy. The setup guide in <code className="text-xs">README.md</code> lists every variable.
      </p>
      <ul className="mt-2 list-inside list-disc space-y-1 text-xs">
        <li>GitHub App: {GITHUB_APP_CONFIGURED ? "configured" : "not configured"}</li>
        <li>Maintainer IDs: {MAINTAINERS_CONFIGURED ? "configured" : "not configured"}</li>
      </ul>
    </Alert>
  );
}
