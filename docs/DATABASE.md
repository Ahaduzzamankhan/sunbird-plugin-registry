# Firestore schema

The registry uses Cloud Firestore. All reads and writes go through the Firebase Admin SDK in server
code; the browser SDK is used only for GitHub authentication. Dates are stored as Firestore
timestamps and converted to `Date` in the data layer.

## Collections

| Collection | Doc ID | Purpose |
| --- | --- | --- |
| `plugins` | plugin slug | Published catalog records. Created only by an approval. |
| `submissions` | auto | Developer submissions with inspection results. |
| `approvals` | deterministic for submission decisions | Reviewer decisions and moderation actions. |
| `downloads` | SHA-256 dedupe key | One record per counted install; expires via TTL. |
| `featured` | plugin slug | Curated featured ordering for the home page. |
| `users` | Firebase Auth UID | GitHub identity and role mirrored for display. |
| `auditLogs` | auto | Maintainer action trail. |

## `plugins/{slug}`

```ts
{
  slug: string;
  name: string;
  nameLower: string;          // alphabetical sorting
  description: string;
  repository: string;         // canonical GitHub or gist URL
  source: "github" | "gist";
  repoOwner: string;
  repoName: string;
  defaultBranch: string;

  authorId: string;           // Firebase UID of the submitter
  authorGithubId: string;     // immutable GitHub account ID
  authorUsername: string;
  authorAvatarUrl: string | null;

  version: string;
  entry: string;              // e.g. dist/plugin.js
  commitSha: string;          // pinned review commit
  checksum: string;           // "sha256:<hex>"
  sizeBytes: number;
  permissions: string[];
  manifest: object | null;
  screenshotUrl: string | null;
  downloadUrl: string;        // raw GitHub URL pinned to commitSha

  downloads: number;          // lifetime counted installs
  dailyDownloads: Record<string, number>; // YYYY-MM-DD => count, 14-day retention

  status: "published" | "suspended";
  featured: boolean;
  approvedBy: string | null;          // Firebase UID
  approvedByUsername: string | null;
  approvedByGithubId: string | null;
  approvedAt: Date | null;
  suspendedAt: Date | null;
  suspendedBy: string | null;
  suspensionReason: string | null;

  submissionId: string;
  keywords: string[];        // word index for search
  createdAt: Date;
  updatedAt: Date;
  publishedAt: Date | null;
}
```

The `Plugin` type in `lib/types.ts` also allows `status: "pending" | "rejected"` because the public
interface is shared with moderation views, but this application only writes `published` and
`suspended` plugin documents. Pending and rejected work lives in `submissions`.

## `submissions/{id}`

```ts
{
  pluginId: string;           // reserved slug
  name, description, repository, source, repoOwner, repoName, defaultBranch;
  additionalInfo: string | null;
  screenshotUrl: string | null;

  version, entry, commitSha, checksum;
  sizeBytes: number;
  permissions: string[];
  manifest: object | null;
  deliverableUrl: string;     // pinned raw URL used on approval

  submitterUid, submitterGithubId, submitterUsername, submitterAvatarUrl;

  status: "pending" | "changes_requested" | "approved" | "rejected";
  validation: {
    outcome: "passed" | "warnings" | "failed";
    checkedAt: Date;
    commitSha: string;
    checks: { id, label, status: "pass" | "warn" | "fail", detail? }[];
  };
  reviewMessage: string | null;
  decidedAt: Date | null;
  decidedBy: string | null;   // reviewer username, for display
  createdAt, updatedAt;
}
```

## `approvals/{id}`

- Submission decisions use a deterministic id: `{submissionId}__{reviewerGithubId}__{decision}`.
  The same reviewer cannot approve or reject twice, and the write is inside the approval
  transaction.
- Moderation actions (suspend, feature, …) use an automatic id so they can repeat over time.

```ts
{
  submissionId, pluginId;
  decision: "approve" | "reject" | "request_changes" | "suspend" | "unsuspend" | "feature" | "unfeature";
  reviewerUid, reviewerGithubId, reviewerUsername;
  reason: string | null;
  commitSha: string | null;
  createdAt: Date;
}
```

## `downloads/{dedupeKey}`

```ts
{
  pluginId, version, commitSha;
  source: string;   // "web", "api", "discord", …
  ipHash: string;   // salted SHA-256 prefix, never the address
  createdAt: Date;
  expiresAt: Date;  // Firestore TTL field
}
```

Doc id = SHA-256 of `pluginId | ipHash | 10-minute bucket`. A second request in the same bucket finds
the document and is not counted. Records expire 30 days after creation; enable a TTL policy on
`expiresAt` in the Firestore console.

## `featured/{slug}`

```ts
{ pluginId: string; featuredBy: string; featuredAt: Date }
```

The home page reads this collection for ordering. `plugins.featured` mirrors the boolean so catalog
cards can render without extra reads. Both are written in one transaction.

## `users/{uid}`

```ts
{
  uid, githubId, username;
  displayName: string | null;
  avatarUrl: string | null;
  role: "developer" | "maintainer";
  createdAt, updatedAt;
}
```

`role` is informational. Authorization always reads `MAINTAINER_GITHUB_IDS` on the server.

## `auditLogs/{id}`

```ts
{
  action: "submission.approve" | "submission.reject" | "submission.request_changes" | "plugin.suspend" | ...;
  actorUid, actorGithubId, actorUsername;
  targetType: "submission" | "plugin";
  targetId: string;
  summary: string;
  metadata?: object;
  createdAt: Date;
}
```

## Indexes

`firestore.indexes.json` contains the composite indexes these queries need:

| Collection | Fields | Used by |
| --- | --- | --- |
| `plugins` | `status`, `createdAt desc` | Catalog lists, admin lists |
| `plugins` | `status`, `downloads desc` | Most downloaded |
| `plugins` | `status`, `nameLower asc` | Alphabetical sort |
| `submissions` | `submitterUid`, `createdAt desc` | Developer dashboard |
| `submissions` | `status`, `createdAt desc` | Review queue, rejected list |
| `submissions` | `submitterUid`, `status` | Open-submission limit |
| `submissions` | `repository`, `status` | Duplicate repository check |
| `submissions` | `pluginId`, `status` | Duplicate name check |
| `approvals` | `submissionId`, `createdAt desc` | Submission history |
| `approvals` | `pluginId`, `createdAt desc` | Plugin history |
| `auditLogs` | `targetId`, `createdAt desc` | Audit trail |
| `downloads` | `pluginId`, `createdAt desc` | Recent installs |

Search and trending fetch up to 500 published documents and rank in memory, because the trending
score is a rolling sum Firestore cannot order by. That keeps the index list small at the cost of a
documented scan cap.

## Security rules

`firestore.rules` allows:

- `plugins`: read only when `resource.data.status == "published"`. No client writes.
- `featured`: public read, no client writes.
- `users`: a signed-in user may read their own document. No client writes.
- `submissions`, `approvals`, `downloads`, `auditLogs`: no client access at all.
- Everything else: denied.

Because the Admin SDK bypasses rules, server code remains the only writer. The rules are a second
line of defence if a client SDK is ever added.

## Atomicity

- **Approval** (`lib/plugins/review.ts`) runs in one transaction: it reads the submission, plugin and
  approval documents, then writes the published plugin, updates the submission, stores the approval
  and appends the audit log. A plugin cannot exist without a decided submission.
- **Moderation** (suspend, unsuspend, feature) updates the plugin, the approval/featured record and
  the audit log in one transaction.
- **Downloads** update the counter, the daily map and the dedupe record in one transaction, so counts
  and recent activity cannot drift apart.
