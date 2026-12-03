# Registry API v1

Base path: `/api/v1` on the registry origin.

The API is the integration contract for external clients, including a future Discord marketplace. It
returns only published, non-suspended plugins and never requires the website frontend.

- JSON in, JSON out. Every response is `Cache-Control: no-store`.
- Every response carries an `X-Request-Id` header; errors repeat it in the body.
- Fields may be added within v1. Existing field names, types and status codes will not change.
- A breaking change ships as `/api/v2`.

## Authentication

| Access | Method |
| --- | --- |
| Public catalog | None. |
| Developer endpoints | Session cookie from the website, or `Authorization: Bearer <firebase-id-token>`. |
| Maintainer endpoints | Same credentials, plus membership in `MAINTAINER_GITHUB_IDS`. |

Session-cookie requests must be same-origin for `POST`; cross-origin writes must use a bearer token.
Bearer tokens are verified with Firebase revocation checks.

```http
Authorization: Bearer <firebase-id-token>
```

A bearer token must belong to a GitHub-linked Firebase account. Roles are never read from the request
body — the server derives them from the immutable GitHub account ID.

## Response envelopes

Success:

```json
{
  "data": [],
  "pagination": { "page": 1, "limit": 20, "total": 0, "hasMore": false },
  "meta": { "version": "v1", "generatedAt": "2026-01-01T00:00:00.000Z" }
}
```

Error:

```json
{
  "error": {
    "code": "repository_validation_failed",
    "message": "The repository did not pass inspection. Fix the items below and submit again.",
    "requestId": "0f8c…",
    "details": { "checks": [{ "id": "artifact-entry", "label": "Entry file", "status": "fail", "detail": "…" }] }
  }
}
```

## Plugin resource

```json
{
  "id": "clear-urls",
  "name": "Clear URLs",
  "description": "Removes tracking parameters from links you send and receive.",
  "version": "1.2.0",
  "author": { "username": "amaanq", "githubId": "1234567", "avatarUrl": "https://…" },
  "repository": "https://github.com/owner/repo",
  "source": "github",
  "entry": "dist/plugin.js",
  "commit": "9f2c…",
  "checksum": "sha256:…",
  "sizeBytes": 18422,
  "permissions": ["http"],
  "screenshotUrl": null,
  "featured": false,
  "downloads": { "total": 128, "last7Days": 12, "last30Days": 40 },
  "installUrl": "https://registry.example/api/v1/plugins/clear-urls/download",
  "artifactUrl": "https://raw.githubusercontent.com/owner/repo/9f2c…/dist/plugin.js",
  "publishedAt": "2026-01-01T00:00:00.000Z",
  "updatedAt": "2026-01-02T00:00:00.000Z",
  "status": "published"
}
```

`installUrl` is the stable installation entry point: it records the install and redirects to
`artifactUrl`, which is pinned to `commit`.

## Public endpoints

### `GET /api/v1/plugins`

| Query | Type | Notes |
| --- | --- | --- |
| `q` | string | Whole-word search over name, description and author. |
| `sort` | `trending` \| `downloads` \| `recent` \| `name` | Default `recent`. |
| `page` | integer | 1-based. Default `1`. |
| `limit` | integer | 1–50. Default `20`. |

```bash
curl "https://registry.example/api/v1/plugins?q=embeds&sort=downloads&limit=5"
```

### `GET /api/v1/plugins/{id}`

Returns one published plugin, or `404` when it is unknown, pending or suspended.

### `GET /api/v1/plugins/trending`

Ranks by recorded installs in the trailing window.

```json
{
  "data": [],
  "pagination": { "page": 1, "limit": 10, "total": 0, "hasMore": false },
  "meta": {
    "version": "v1",
    "generatedAt": "…",
    "window": { "days": 7, "metric": "recorded_installs" }
  }
}
```

Score = sum of daily install counts for the last 7 days. Ties break on lifetime installs, then
publication date.

### `GET /api/v1/plugins/popular`

Lifetime recorded installs, descending.

### `GET /api/v1/plugins/recent`

Publication date, newest first.

### `GET /api/v1/plugins/{id}/metadata`

The plugin resource plus:

```json
{
  "manifest": { "name": "Clear URLs", "version": "1.2.0", "entry": "dist/plugin.js", "permissions": ["http"], "source": "manifest" },
  "defaultBranch": "main",
  "repositoryOwner": "owner",
  "repositoryName": "repo",
  "sourceSubmission": "submissionId",
  "approved": { "by": "amaanq", "at": "2026-01-01T00:00:00.000Z" },
  "publishedAt": "2026-01-01T00:00:00.000Z",
  "createdAt": "2026-01-01T00:00:00.000Z"
}
```

### `GET /api/v1/plugins/{id}/download`

Records an install and responds with `302` to the pinned artifact.

- Counts at most one install per client, per plugin, per 10 minutes. The dedupe key is a salted hash
  of the client address; raw IPs are not stored.
- `?source=` is an optional label (`web`, `discord`, …) stored with the record. It is validated to
  `[a-z][a-z0-9_-]{0,20}` and defaults to `web`.
- Response headers: `X-Plugin-Version`, `X-Plugin-Commit`, `X-Checksum-SHA256`.

```bash
curl -I "https://registry.example/api/v1/plugins/clear-urls/download?source=discord"
```

Unknown, unpublished and suspended plugins return `404`.

## Submission endpoints

### `POST /api/v1/submissions`

Requires a developer session or bearer token.

| Field | Required | Notes |
| --- | --- | --- |
| `name` | Yes | 3–60 characters. Letters, numbers, spaces and `. _ & ' ( ) + -`. |
| `description` | Yes | 20–500 characters. |
| `repository` | Yes | GitHub repository root or public gist URL. |
| `version` | No | Semver. Falls back to the manifest, then `package.json`. |
| `screenshotUrl` | No | Public `https://` image URL. Never fetched by the server. |
| `additionalInfo` | No | Up to 2000 characters for the reviewer. |
| `githubAccessToken` | No | GitHub OAuth token; used only to verify push access. |

```bash
curl -X POST "https://registry.example/api/v1/submissions" \
  -H "Authorization: Bearer $ID_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Clear URLs",
    "description": "Removes tracking parameters from links you send and receive.",
    "repository": "https://github.com/owner/repo"
  }'
```

Responses:

- `201` — submission created with `status: "pending"` and the inspection results.
- `422` with `code: "repository_validation_failed"` — the repository was inspected and failed;
  `error.details.checks` lists every check.
- `422` with `code: "invalid_fields"` — `error.details.fields` maps field names to messages.
- `409` — plugin name taken, duplicate open submission for the repository, or 5 open submissions
  already.
- `429` — rate limited (10 per hour per developer and per IP).

The submitter must control the repository: the account owns it, the GitHub App is installed on it by
that account, or the verified GitHub token has push access. The default branch is pinned to the
current commit at submission time.

Submitting an existing plugin's name is allowed only for that plugin's owner, which is how an updated
version is reviewed. Approval replaces the pinned commit and version but keeps install counts and the
feature flag. A different account using the name returns `409` with `code: "plugin_exists"`.

### `GET /api/v1/submissions/{id}`

Owners and maintainers only. Returns the submission with its validation results.

## Administrative endpoints

All require a maintainer. One approval is sufficient to publish.

### `POST /api/v1/submissions/{id}/approve`

Body: `{ "note": "optional" }`

Publishes the pinned artifact in a Firestore transaction and records the reviewer, timestamp, commit
and checksum. A duplicate approval from the same maintainer returns `409`.

```json
{ "data": { "submission": { "…": "…" }, "pluginId": "clear-urls", "publishedAt": "…", "commit": "9f2c…" } }
```

### `POST /api/v1/submissions/{id}/reject`

Body: `{ "reason": "required" }`. Closes the submission.

### `POST /api/v1/submissions/{id}/request-changes`

Body: `{ "reason": "required" }`. The developer can address the feedback and submit again.

### `POST /api/v1/admin/plugins/{id}/suspend`

Body: `{ "reason": "required" }`. Removes a published plugin from the catalog and API immediately.

### `POST /api/v1/admin/plugins/{id}/unsuspend`

Restores the approved version.

### `POST /api/v1/admin/plugins/{id}/feature`

Body: `{ "featured": true | false }`. Defaults to `true`.

## Rate limits

| Scope | Limit |
| --- | --- |
| Public read endpoints | 120 requests per minute per IP |
| Download | 30 requests per minute per IP |
| Create submission | 10 per hour per IP and per developer |
| Maintainer actions | 60 per minute per IP |
| Session creation | 20 per minute per IP |

Limits are enforced per server instance; download deduplication is additionally backed by Firestore.
`429` responses include `Retry-After` in seconds.

## Status codes

| Status | Code | Meaning |
| --- | --- | --- |
| 400 | `invalid_request` | Malformed input. |
| 401 | `unauthenticated` | No valid session or bearer token. |
| 403 | `forbidden` | Authenticated, not allowed. |
| 404 | `not_found` | Unknown plugin or submission. |
| 409 | `conflict` | Duplicate decision, taken id, too many open submissions. |
| 413 | `artifact_too_large` | Artifact exceeds 2 MB. |
| 422 | `repository_validation_failed` | Inspection failed; see `error.details.checks`. |
| 429 | `rate_limited` / `github_rate_limited` | Retry after the indicated delay. |
| 502 | `github_error` | GitHub is unavailable or refused the request. |
| 503 | `configuration_error` | Server credentials are missing. |

## CORS

Cross-origin browser requests are allowed only for origins listed in `API_ALLOWED_ORIGINS`
(comma-separated). Preflight requests return `204` with the allowed methods (`GET`, `POST`,
`OPTIONS`) and headers (`Authorization`, `Content-Type`). Requests from the registry's own origin do
not need CORS.

## Versioning policy

- The major version is part of the path.
- Additive changes (new fields, new endpoints) may ship at any time.
- Removals or semantic changes ship under a new major version, with both served during migration.
- `meta.version` repeats the served API version.
