export interface EndpointParam {
  name: string;
  type: string;
  description: string;
}

export interface EndpointDoc {
  method: "GET" | "POST";
  path: string;
  summary: string;
  auth: "Public" | "Developer" | "Maintainer";
  params?: EndpointParam[];
  returns: string;
  notes?: string[];
}

export const PUBLIC_ENDPOINTS: EndpointDoc[] = [
  {
    method: "GET",
    path: "/api/v1/plugins",
    summary: "List published plugins.",
    auth: "Public",
    params: [
      { name: "q", type: "string", description: "Whole-word search over name, description and author." },
      { name: "sort", type: "trending | downloads | recent | name", description: "Defaults to recent." },
      { name: "page", type: "integer", description: "1-based page number. Defaults to 1." },
      { name: "limit", type: "integer", description: "1–50. Defaults to 20." },
    ],
    returns: "Array of plugin resources with pagination.",
  },
  {
    method: "GET",
    path: "/api/v1/plugins/{id}",
    summary: "Fetch one published plugin.",
    auth: "Public",
    returns: "A single plugin resource.",
    notes: ["Suspended and unpublished plugins return 404."],
  },
  {
    method: "GET",
    path: "/api/v1/plugins/trending",
    summary: "Rank by installs in the trailing window.",
    auth: "Public",
    params: [
      { name: "page", type: "integer", description: "1-based page number." },
      { name: "limit", type: "integer", description: "1–50. Defaults to 10." },
    ],
    returns: "Ranked plugins and a meta.window describing the period.",
    notes: ["Score is the sum of recorded installs over the last 7 days."],
  },
  {
    method: "GET",
    path: "/api/v1/plugins/popular",
    summary: "Rank by total recorded installs.",
    auth: "Public",
    returns: "Ranked plugins with pagination.",
  },
  {
    method: "GET",
    path: "/api/v1/plugins/recent",
    summary: "Newest published plugins first.",
    auth: "Public",
    returns: "Plugins ordered by publication date.",
  },
  {
    method: "GET",
    path: "/api/v1/plugins/{id}/metadata",
    summary: "Full metadata, including the manifest and approval record.",
    auth: "Public",
    returns: "Plugin resource plus manifest, source and approval fields.",
  },
  {
    method: "GET",
    path: "/api/v1/plugins/{id}/download",
    summary: "Record an install and redirect to the pinned artifact.",
    auth: "Public",
    params: [{ name: "source", type: "string", description: "Optional label such as discord or web." }],
    returns: "302 redirect to raw.githubusercontent.com or gist.githubusercontent.com.",
    notes: [
      "Records one install per client per plugin per 10 minutes.",
      "Response headers include X-Plugin-Version, X-Plugin-Commit and X-Checksum-SHA256.",
      "The redirect target never changes without a new approval.",
    ],
  },
];

export const SUBMISSION_ENDPOINTS: EndpointDoc[] = [
  {
    method: "POST",
    path: "/api/v1/submissions",
    summary: "Inspect a repository and create a submission.",
    auth: "Developer",
    params: [
      { name: "name", type: "string", description: "3–60 characters." },
      { name: "description", type: "string", description: "20–500 characters." },
      { name: "repository", type: "string", description: "https://github.com/owner/repo or a public gist URL." },
      { name: "version", type: "string", description: "Optional semver; defaults to the manifest or package.json." },
      { name: "screenshotUrl", type: "string", description: "Optional https image URL." },
      { name: "additionalInfo", type: "string", description: "Optional note for the reviewer, up to 2000 characters." },
      { name: "githubAccessToken", type: "string", description: "Optional GitHub OAuth token used to verify push access." },
    ],
    returns: "201 with the submission and its inspection results.",
    notes: [
      "Fails with 422 and the check list when the repository does not pass inspection.",
      "The default branch is pinned to a commit at submission time.",
      "At most 5 submissions per developer may be open at once.",
    ],
  },
  {
    method: "GET",
    path: "/api/v1/submissions/{id}",
    summary: "Read a submission and its validation results.",
    auth: "Developer",
    returns: "The submission. Owners and maintainers only.",
  },
];

export const ADMIN_ENDPOINTS: EndpointDoc[] = [
  {
    method: "POST",
    path: "/api/v1/submissions/{id}/approve",
    summary: "Approve and publish the pinned artifact.",
    auth: "Maintainer",
    params: [{ name: "note", type: "string", description: "Optional note stored in the approval record." }],
    returns: "The approved submission and plugin id.",
    notes: ["One approval is enough. A second approval from the same maintainer is rejected."],
  },
  {
    method: "POST",
    path: "/api/v1/submissions/{id}/reject",
    summary: "Reject a submission.",
    auth: "Maintainer",
    params: [{ name: "reason", type: "string", description: "Required. Shown to the developer." }],
    returns: "The rejected submission.",
  },
  {
    method: "POST",
    path: "/api/v1/submissions/{id}/request-changes",
    summary: "Ask the developer for changes.",
    auth: "Maintainer",
    params: [{ name: "reason", type: "string", description: "Required. Shown to the developer." }],
    returns: "The updated submission.",
  },
  {
    method: "POST",
    path: "/api/v1/admin/plugins/{id}/suspend",
    summary: "Remove a published plugin from the catalog and API.",
    auth: "Maintainer",
    params: [{ name: "reason", type: "string", description: "Required. Stored with the action." }],
    returns: "The plugin id and new status.",
  },
  {
    method: "POST",
    path: "/api/v1/admin/plugins/{id}/unsuspend",
    summary: "Restore a suspended plugin.",
    auth: "Maintainer",
    returns: "The plugin id and new status.",
  },
  {
    method: "POST",
    path: "/api/v1/admin/plugins/{id}/feature",
    summary: "Feature or unfeature a published plugin.",
    auth: "Maintainer",
    params: [{ name: "featured", type: "boolean", description: "Defaults to true." }],
    returns: "The plugin id and featured flag.",
  },
];

export const ERROR_CODES: { status: string; code: string; meaning: string }[] = [
  { status: "400", code: "invalid_request", meaning: "Missing or malformed input." },
  { status: "401", code: "unauthenticated", meaning: "No valid bearer token or session." },
  { status: "403", code: "forbidden", meaning: "Authenticated but not allowed." },
  { status: "404", code: "not_found", meaning: "Unknown plugin or submission." },
  { status: "409", code: "conflict", meaning: "Duplicate decision, existing plugin id, or too many open submissions." },
  { status: "413", code: "artifact_too_large", meaning: "Artifact exceeds the 2 MB limit." },
  { status: "422", code: "repository_validation_failed", meaning: "The repository failed inspection; error.details.checks lists why." },
  { status: "429", code: "rate_limited", meaning: "Too many requests. Retry-After is set in seconds." },
  { status: "503", code: "configuration_error", meaning: "Server credentials are missing." },
];

export const RATE_LIMITS: { scope: string; limit: string }[] = [
  { scope: "Public read endpoints", limit: "120 requests per minute per IP" },
  { scope: "Plugin download", limit: "30 requests per minute per IP, one counted install per plugin per 10 minutes" },
  { scope: "Create submission", limit: "10 per hour per IP and per developer" },
  { scope: "Maintainer actions", limit: "60 per minute per IP" },
];
