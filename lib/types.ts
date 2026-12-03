/**
 * Domain types shared by the server, API and UI.
 *
 * Firestore stores dates as Timestamps; everything above the data layer uses
 * `Date`. `null` means "known to be empty", `undefined` means "not recorded".
 */

export type PluginStatus = "pending" | "published" | "rejected" | "suspended";
export type SubmissionStatus = "pending" | "changes_requested" | "approved" | "rejected";

export type MaintainerDecision = "approve" | "reject" | "request_changes" | "suspend" | "unsuspend" | "feature" | "unfeature";

export type RepositorySource = "github" | "gist";

export type CheckStatus = "pass" | "warn" | "fail";

export interface ValidationCheck {
  id: string;
  label: string;
  status: CheckStatus;
  detail?: string;
}

export type ValidationOutcome = "passed" | "warnings" | "failed";

export interface ValidationResult {
  outcome: ValidationOutcome;
  checkedAt: Date;
  commitSha: string;
  checks: ValidationCheck[];
}

/** Parsed from sunbird.plugin.json or the `// @` header comment. */
export interface PluginManifest {
  name?: string;
  id?: string;
  description?: string;
  version?: string;
  author?: string;
  entry?: string;
  permissions?: string[];
  minSunbird?: string;
  source: "manifest" | "header" | "none";
}

export interface DownloadStats {
  total: number;
  last7Days: number;
  last30Days: number;
}

export interface PluginRecord {
  /** Firestore document id, equal to the unique slug. */
  id: string;
  slug: string;
  /** Lowercased name, used for alphabetical ordering. */
  nameLower: string;
  name: string;
  description: string;
  repository: string;
  source: RepositorySource;
  repoOwner: string;
  repoName: string;
  defaultBranch: string;

  authorId: string;
  authorGithubId: string;
  authorUsername: string;
  authorAvatarUrl?: string | null;

  version: string;
  entry: string;
  commitSha: string;
  checksum: string;
  sizeBytes: number;
  permissions: string[];
  manifest: PluginManifest | null;
  screenshotUrl?: string | null;

  /** Full URL pinned to commitSha; never a moving branch. */
  downloadUrl: string;

  downloads: number;
  /** YYYY-MM-DD => installs, pruned to the retention window. */
  dailyDownloads: Record<string, number>;

  status: PluginStatus;
  featured: boolean;
  approvedBy: string | null;
  approvedByUsername: string | null;
  approvedByGithubId: string | null;
  approvedAt: Date | null;
  suspendedAt?: Date | null;
  suspendedBy?: string | null;
  suspensionReason?: string | null;
  submissionId: string;
  keywords: string[];

  createdAt: Date;
  updatedAt: Date;
  publishedAt: Date | null;
}

export interface SubmissionRecord {
  id: string;
  /** Planned plugin document id (slug). */
  pluginId: string;
  name: string;
  description: string;
  repository: string;
  source: RepositorySource;
  repoOwner: string;
  repoName: string;
  defaultBranch: string;
  additionalInfo?: string | null;
  screenshotUrl?: string | null;

  version: string;
  entry: string;
  commitSha: string;
  checksum: string;
  sizeBytes: number;
  permissions: string[];
  manifest: PluginManifest | null;
  /** Raw artifact URL pinned to the reviewed commit. */
  deliverableUrl: string;

  submitterUid: string;
  submitterGithubId: string;
  submitterUsername: string;
  submitterAvatarUrl?: string | null;

  status: SubmissionStatus;
  validation: ValidationResult;
  reviewMessage?: string | null;
  decidedAt?: Date | null;
  decidedBy?: string | null;

  createdAt: Date;
  updatedAt: Date;
}

export interface ApprovalRecord {
  id: string;
  submissionId: string;
  pluginId: string;
  decision: MaintainerDecision;
  reviewerUid: string;
  reviewerGithubId: string;
  reviewerUsername: string;
  reason: string | null;
  commitSha: string | null;
  createdAt: Date;
}

export interface AuditLogRecord {
  id: string;
  action: string;
  actorUid: string;
  actorGithubId: string;
  actorUsername: string;
  targetType: "submission" | "plugin";
  targetId: string;
  summary: string;
  metadata?: Record<string, string | number | boolean | null>;
  createdAt: Date;
}

export interface DownloadRecord {
  id: string;
  pluginId: string;
  version: string;
  commitSha: string;
  source: string;
  createdAt: Date;
  expiresAt: Date;
}

export interface FeaturedRecord {
  pluginId: string;
  featuredBy: string;
  featuredAt: Date;
}

export interface UserRecord {
  uid: string;
  githubId: string;
  username: string;
  displayName: string | null;
  avatarUrl: string | null;
  role: "developer" | "maintainer";
  createdAt: Date;
  updatedAt: Date;
}

export interface SessionUser {
  uid: string;
  githubId: string;
  username: string;
  displayName: string | null;
  avatarUrl: string | null;
  isMaintainer: boolean;
}

/** Public API resource for a plugin. Stable across v1. */
export interface PluginResource {
  id: string;
  name: string;
  description: string;
  version: string;
  author: {
    username: string;
    githubId: string;
    avatarUrl: string | null;
  };
  repository: string;
  source: RepositorySource;
  entry: string;
  commit: string;
  checksum: string;
  sizeBytes: number;
  permissions: string[];
  screenshotUrl: string | null;
  featured: boolean;
  downloads: DownloadStats;
  installUrl: string;
  artifactUrl: string;
  publishedAt: string | null;
  updatedAt: string;
  status: "published";
}
