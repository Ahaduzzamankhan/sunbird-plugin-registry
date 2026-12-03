import type { DocumentData, Query } from "firebase-admin/firestore";
import { getDb } from "@/lib/firebase/admin";
import { toDate, toNullableDate } from "@/lib/firebase/convert";
import type { SortOption } from "@/lib/constants";
import type {
  ApprovalRecord,
  AuditLogRecord,
  DownloadRecord,
  DownloadStats,
  FeaturedRecord,
  PluginManifest,
  PluginRecord,
  PluginStatus,
  SubmissionRecord,
  SubmissionStatus,
  UserRecord,
  ValidationResult,
} from "@/lib/types";
import { buildKeywords } from "./naming";
import { sumRecentDays, trendingScore } from "./stats";

const PLUGINS = "plugins";
const SUBMISSIONS = "submissions";
const APPROVALS = "approvals";
const DOWNLOADS = "downloads";
const FEATURED = "featured";
const AUDIT = "auditLogs";
const USERS = "users";

/** Full catalog reads are capped; search and trending rank in memory. */
const CATALOG_SCAN_LIMIT = 500;

function str(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function num(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function bool(value: unknown, fallback = false): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function strArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === "string") : [];
}

function dailyMap(value: unknown): Record<string, number> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const out: Record<string, number> = {};
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(key) && typeof entry === "number" && Number.isFinite(entry)) {
      out[key] = entry;
    }
  }
  return out;
}

function manifest(value: unknown): PluginManifest | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  return {
    name: typeof record.name === "string" ? record.name : undefined,
    id: typeof record.id === "string" ? record.id : undefined,
    description: typeof record.description === "string" ? record.description : undefined,
    version: typeof record.version === "string" ? record.version : undefined,
    author: typeof record.author === "string" ? record.author : undefined,
    entry: typeof record.entry === "string" ? record.entry : undefined,
    permissions: strArray(record.permissions),
    minSunbird: typeof record.minSunbird === "string" ? record.minSunbird : undefined,
    source: record.source === "manifest" || record.source === "header" ? record.source : "none",
  };
}

function validation(value: unknown): ValidationResult {
  if (!value || typeof value !== "object") {
    return { outcome: "failed", checkedAt: new Date(0), commitSha: "", checks: [] };
  }
  const record = value as Record<string, unknown>;
  const checks = Array.isArray(record.checks) ? record.checks : [];
  return {
    outcome: record.outcome === "passed" || record.outcome === "warnings" ? record.outcome : "failed",
    checkedAt: toDate(record.checkedAt),
    commitSha: str(record.commitSha),
    checks: checks.flatMap((entry) => {
      if (!entry || typeof entry !== "object") return [];
      const item = entry as Record<string, unknown>;
      const status = item.status === "pass" || item.status === "warn" || item.status === "fail" ? item.status : "fail";
      return [
        {
          id: str(item.id),
          label: str(item.label),
          status,
          detail: typeof item.detail === "string" ? item.detail : undefined,
        },
      ];
    }),
  };
}

export function mapPlugin(id: string, data: DocumentData): PluginRecord {
  const name = str(data.name, id);
  return {
    id,
    slug: str(data.slug, id),
    nameLower: str(data.nameLower, name.toLowerCase()),
    name,
    description: str(data.description),
    repository: str(data.repository),
    source: data.source === "gist" ? "gist" : "github",
    repoOwner: str(data.repoOwner),
    repoName: str(data.repoName),
    defaultBranch: str(data.defaultBranch, "main"),
    authorId: str(data.authorId),
    authorGithubId: str(data.authorGithubId),
    authorUsername: str(data.authorUsername, "unknown"),
    authorAvatarUrl: typeof data.authorAvatarUrl === "string" ? data.authorAvatarUrl : null,
    version: str(data.version, "0.0.0"),
    entry: str(data.entry),
    commitSha: str(data.commitSha),
    checksum: str(data.checksum),
    sizeBytes: num(data.sizeBytes),
    permissions: strArray(data.permissions),
    manifest: manifest(data.manifest),
    screenshotUrl: typeof data.screenshotUrl === "string" ? data.screenshotUrl : null,
    downloadUrl: str(data.downloadUrl),
    downloads: num(data.downloads),
    dailyDownloads: dailyMap(data.dailyDownloads),
    status: (["pending", "published", "rejected", "suspended"].includes(str(data.status))
      ? str(data.status)
      : "pending") as PluginStatus,
    featured: bool(data.featured),
    approvedBy: typeof data.approvedBy === "string" ? data.approvedBy : null,
    approvedByUsername: typeof data.approvedByUsername === "string" ? data.approvedByUsername : null,
    approvedByGithubId: typeof data.approvedByGithubId === "string" ? data.approvedByGithubId : null,
    approvedAt: toNullableDate(data.approvedAt),
    suspendedAt: toNullableDate(data.suspendedAt),
    suspendedBy: typeof data.suspendedBy === "string" ? data.suspendedBy : null,
    suspensionReason: typeof data.suspensionReason === "string" ? data.suspensionReason : null,
    submissionId: str(data.submissionId),
    keywords: strArray(data.keywords),
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
    publishedAt: toNullableDate(data.publishedAt),
  };
}

export function mapSubmission(id: string, data: DocumentData): SubmissionRecord {
  return {
    id,
    pluginId: str(data.pluginId, id),
    name: str(data.name),
    description: str(data.description),
    repository: str(data.repository),
    source: data.source === "gist" ? "gist" : "github",
    repoOwner: str(data.repoOwner),
    repoName: str(data.repoName),
    defaultBranch: str(data.defaultBranch, "main"),
    additionalInfo: typeof data.additionalInfo === "string" ? data.additionalInfo : null,
    screenshotUrl: typeof data.screenshotUrl === "string" ? data.screenshotUrl : null,
    version: str(data.version, "0.0.0"),
    entry: str(data.entry),
    commitSha: str(data.commitSha),
    checksum: str(data.checksum),
    sizeBytes: num(data.sizeBytes),
    permissions: strArray(data.permissions),
    manifest: manifest(data.manifest),
    deliverableUrl: str(data.deliverableUrl),
    submitterUid: str(data.submitterUid),
    submitterGithubId: str(data.submitterGithubId),
    submitterUsername: str(data.submitterUsername),
    submitterAvatarUrl: typeof data.submitterAvatarUrl === "string" ? data.submitterAvatarUrl : null,
    status: (["pending", "changes_requested", "approved", "rejected"].includes(str(data.status))
      ? str(data.status)
      : "pending") as SubmissionStatus,
    validation: validation(data.validation),
    reviewMessage: typeof data.reviewMessage === "string" ? data.reviewMessage : null,
    decidedAt: toNullableDate(data.decidedAt),
    decidedBy: typeof data.decidedBy === "string" ? data.decidedBy : null,
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
  };
}

function mapApproval(id: string, data: DocumentData): ApprovalRecord {
  return {
    id,
    submissionId: str(data.submissionId),
    pluginId: str(data.pluginId),
    decision: (["approve", "reject", "request_changes", "suspend", "unsuspend", "feature", "unfeature"].includes(
      str(data.decision),
    )
      ? str(data.decision)
      : "approve") as ApprovalRecord["decision"],
    reviewerUid: str(data.reviewerUid),
    reviewerGithubId: str(data.reviewerGithubId),
    reviewerUsername: str(data.reviewerUsername, "unknown"),
    reason: typeof data.reason === "string" ? data.reason : null,
    commitSha: typeof data.commitSha === "string" ? data.commitSha : null,
    createdAt: toDate(data.createdAt),
  };
}

function mapAudit(id: string, data: DocumentData): AuditLogRecord {
  return {
    id,
    action: str(data.action),
    actorUid: str(data.actorUid),
    actorGithubId: str(data.actorGithubId),
    actorUsername: str(data.actorUsername, "unknown"),
    targetType: data.targetType === "plugin" ? "plugin" : "submission",
    targetId: str(data.targetId),
    summary: str(data.summary),
    createdAt: toDate(data.createdAt),
  };
}

export function downloadStats(plugin: PluginRecord): DownloadStats {
  return {
    total: plugin.downloads,
    last7Days: sumRecentDays(plugin.dailyDownloads, 7),
    last30Days: sumRecentDays(plugin.dailyDownloads, 30),
  };
}

export interface PluginListResult {
  items: PluginRecord[];
  total: number;
  page: number;
  limit: number;
  hasMore: boolean;
}

function sortPlugins(items: PluginRecord[], sort: SortOption): PluginRecord[] {
  const sorted = [...items];
  switch (sort) {
    case "trending":
      sorted.sort(
        (a, b) =>
          trendingScore(b) - trendingScore(a) || b.downloads - a.downloads || b.createdAt.getTime() - a.createdAt.getTime(),
      );
      break;
    case "downloads":
      sorted.sort((a, b) => b.downloads - a.downloads || a.nameLower.localeCompare(b.nameLower));
      break;
    case "name":
      sorted.sort((a, b) => a.nameLower.localeCompare(b.nameLower));
      break;
    case "recent":
    default:
      sorted.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
      break;
  }
  return sorted;
}

export async function listPublishedPlugins(options: {
  q?: string;
  sort: SortOption;
  page: number;
  limit: number;
}): Promise<PluginListResult> {
  const db = getDb();
  const page = Math.max(1, Math.floor(options.page) || 1);
  const limit = Math.min(50, Math.max(1, Math.floor(options.limit) || 12));
  const query = (options.q ?? "").trim();

  if (query || options.sort === "trending") {
    // Whole-catalog scan, capped. Firestore cannot compute the trending score.
    const snapshot = await db
      .collection(PLUGINS)
      .where("status", "==", "published")
      .limit(CATALOG_SCAN_LIMIT)
      .get();
    let items = snapshot.docs.map((doc) => mapPlugin(doc.id, doc.data()));

    const tokens = buildKeywords(query).slice(0, 5);
    if (tokens.length > 0) {
      items = items.filter((plugin) => {
        const haystack = `${plugin.name} ${plugin.description} ${plugin.authorUsername}`.toLowerCase();
        return tokens.every((token) => plugin.keywords.includes(token) || haystack.includes(token));
      });
    }

    const sorted = sortPlugins(items, options.sort);
    const total = sorted.length;
    const offset = (page - 1) * limit;
    return {
      items: sorted.slice(offset, offset + limit),
      total,
      page,
      limit,
      hasMore: offset + limit < total,
    };
  }

  const base = db.collection(PLUGINS).where("status", "==", "published");
  const orderField = options.sort === "downloads" ? "downloads" : options.sort === "name" ? "nameLower" : "createdAt";
  const orderDirection = options.sort === "name" ? "asc" : "desc";

  const [countSnapshot, pageSnapshot] = await Promise.all([
    db.collection(PLUGINS).where("status", "==", "published").count().get(),
    base
      .orderBy(orderField, orderDirection)
      .offset((page - 1) * limit)
      .limit(limit)
      .get(),
  ]);

  const total = countSnapshot.data().count;
  return {
    items: pageSnapshot.docs.map((doc) => mapPlugin(doc.id, doc.data())),
    total,
    page,
    limit,
    hasMore: page * limit < total,
  };
}

export async function getPlugin(id: string): Promise<PluginRecord | null> {
  if (!id) return null;
  const snapshot = await getDb().collection(PLUGINS).doc(id).get();
  if (!snapshot.exists) return null;
  return mapPlugin(snapshot.id, snapshot.data() ?? {});
}

export async function getFeaturedPlugins(limit = 6): Promise<PluginRecord[]> {
  const db = getDb();
  const snapshot = await db.collection(FEATURED).orderBy("featuredAt", "desc").limit(limit).get();
  if (snapshot.empty) return [];

  const refs = snapshot.docs.map((doc) => db.collection(PLUGINS).doc(doc.id));
  const plugins = await db.getAll(...refs);
  const order = new Map(snapshot.docs.map((doc, index) => [doc.id, index]));

  return plugins
    .filter((doc) => doc.exists)
    .map((doc) => mapPlugin(doc.id, doc.data() ?? {}))
    .filter((plugin) => plugin.status === "published")
    .sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
}

export async function listTrendingPlugins(limit = 6): Promise<PluginRecord[]> {
  const result = await listPublishedPlugins({ sort: "trending", page: 1, limit });
  return result.items;
}

export async function listPluginsByStatus(status: PluginStatus, limit = 50): Promise<PluginRecord[]> {
  const snapshot = await getDb()
    .collection(PLUGINS)
    .where("status", "==", status)
    .orderBy("createdAt", "desc")
    .limit(limit)
    .get();
  return snapshot.docs.map((doc) => mapPlugin(doc.id, doc.data()));
}

export async function listSubmissions(options: {
  status?: SubmissionStatus;
  submitterUid?: string;
  limit?: number;
}): Promise<SubmissionRecord[]> {
  let query: Query = getDb().collection(SUBMISSIONS);

  if (options.status) {
    query = query.where("status", "==", options.status);
  }
  if (options.submitterUid) {
    query = query.where("submitterUid", "==", options.submitterUid);
  }

  const snapshot = await query.orderBy("createdAt", "desc").limit(options.limit ?? 50).get();
  return snapshot.docs.map((doc) => mapSubmission(doc.id, doc.data()));
}

export async function getSubmission(id: string): Promise<SubmissionRecord | null> {
  if (!id) return null;
  const snapshot = await getDb().collection(SUBMISSIONS).doc(id).get();
  if (!snapshot.exists) return null;
  return mapSubmission(snapshot.id, snapshot.data() ?? {});
}

export async function countOpenSubmissions(uid: string): Promise<number> {
  const snapshot = await getDb()
    .collection(SUBMISSIONS)
    .where("submitterUid", "==", uid)
    .where("status", "in", ["pending", "changes_requested"])
    .count()
    .get();
  return snapshot.data().count;
}

export async function findOpenSubmissionForRepository(repository: string): Promise<SubmissionRecord | null> {
  const snapshot = await getDb()
    .collection(SUBMISSIONS)
    .where("repository", "==", repository)
    .where("status", "==", "pending")
    .limit(1)
    .get();
  if (snapshot.empty) return null;
  const doc = snapshot.docs[0];
  return mapSubmission(doc.id, doc.data());
}

export async function pluginExists(id: string): Promise<boolean> {
  const snapshot = await getDb().collection(PLUGINS).doc(id).get();
  return snapshot.exists;
}

export async function listApprovalsForSubmission(submissionId: string): Promise<ApprovalRecord[]> {
  const snapshot = await getDb()
    .collection(APPROVALS)
    .where("submissionId", "==", submissionId)
    .orderBy("createdAt", "desc")
    .limit(50)
    .get();
  return snapshot.docs.map((doc) => mapApproval(doc.id, doc.data()));
}

export async function listApprovalsForPlugin(pluginId: string): Promise<ApprovalRecord[]> {
  const snapshot = await getDb()
    .collection(APPROVALS)
    .where("pluginId", "==", pluginId)
    .orderBy("createdAt", "desc")
    .limit(50)
    .get();
  return snapshot.docs.map((doc) => mapApproval(doc.id, doc.data()));
}

export async function listAuditForTarget(targetId: string, limit = 25): Promise<AuditLogRecord[]> {
  const snapshot = await getDb()
    .collection(AUDIT)
    .where("targetId", "==", targetId)
    .orderBy("createdAt", "desc")
    .limit(limit)
    .get();
  return snapshot.docs.map((doc) => mapAudit(doc.id, doc.data()));
}

export async function listRecentDownloads(pluginId: string, limit = 20): Promise<DownloadRecord[]> {
  const snapshot = await getDb()
    .collection(DOWNLOADS)
    .where("pluginId", "==", pluginId)
    .orderBy("createdAt", "desc")
    .limit(limit)
    .get();
  return snapshot.docs.map((doc) => ({
    id: doc.id,
    pluginId: str(doc.get("pluginId")),
    version: str(doc.get("version")),
    commitSha: str(doc.get("commitSha")),
    source: str(doc.get("source"), "web"),
    createdAt: toDate(doc.get("createdAt")),
    expiresAt: toDate(doc.get("expiresAt")),
  }));
}

export async function getFeaturedRecord(pluginId: string): Promise<FeaturedRecord | null> {
  const doc = await getDb().collection(FEATURED).doc(pluginId).get();
  if (!doc.exists) return null;
  return {
    pluginId: doc.id,
    featuredBy: str(doc.get("featuredBy")),
    featuredAt: toDate(doc.get("featuredAt")),
  };
}

export async function getUser(uid: string): Promise<UserRecord | null> {
  const doc = await getDb().collection(USERS).doc(uid).get();
  if (!doc.exists) return null;
  const data = doc.data() ?? {};
  return {
    uid: doc.id,
    githubId: str(data.githubId),
    username: str(data.username, "unknown"),
    displayName: typeof data.displayName === "string" ? data.displayName : null,
    avatarUrl: typeof data.avatarUrl === "string" ? data.avatarUrl : null,
    role: data.role === "maintainer" ? "maintainer" : "developer",
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
  };
}
