import { getDb } from "@/lib/firebase/admin";
import { isMaintainerGithubId } from "@/lib/config";
import { conflict, forbidden, notFound, validationFailed } from "@/lib/errors";
import type { ApprovalRecord, PluginRecord, SessionUser, SubmissionRecord } from "@/lib/types";
import { buildKeywords } from "./naming";
import { mapPlugin, mapSubmission } from "./repository";

const PLUGINS = "plugins";
const SUBMISSIONS = "submissions";
const APPROVALS = "approvals";
const AUDIT = "auditLogs";
const FEATURED = "featured";

function assertReviewer(user: SessionUser): void {
  if (!user.isMaintainer || !isMaintainerGithubId(user.githubId)) {
    throw forbidden("Only Sunbird maintainers can review submissions.");
  }
}

function reviewMessage(reason: string | undefined, required: boolean): string | null {
  const value = (reason ?? "").trim();
  if (required && value.length < 3) {
    throw validationFailed("A reason of at least 3 characters is required.");
  }
  if (value.length > 1000) throw validationFailed("Keep the reason under 1000 characters.");
  return value || null;
}

interface ApprovalOutcome {
  plugin: PluginRecord;
  submission: SubmissionRecord;
  approval: ApprovalRecord;
}

/**
 * Approval requires exactly one maintainer. The approval document id is
 * deterministic per reviewer, so the same maintainer cannot approve twice,
 * and the plugin only becomes published inside this transaction.
 */
export async function approveSubmission(options: {
  submissionId: string;
  reviewer: SessionUser;
  note?: string;
}): Promise<ApprovalOutcome> {
  assertReviewer(options.reviewer);

  const db = getDb();
  const submissionRef = db.collection(SUBMISSIONS).doc(options.submissionId);
  const approvalRef = db.collection(APPROVALS).doc(`${options.submissionId}__${options.reviewer.githubId}__approve`);
  const auditRef = db.collection(AUDIT).doc();
  const note = reviewMessage(options.note, false);

  return db.runTransaction(async (tx) => {
    const submissionSnapshot = await tx.get(submissionRef);
    if (!submissionSnapshot.exists) throw notFound("Submission not found.");

    const submission = mapSubmission(submissionSnapshot.id, submissionSnapshot.data() ?? {});
    if (submission.status === "approved") throw conflict("This submission is already approved.");
    if (submission.status === "rejected") throw conflict("This submission was rejected. Ask the developer to submit a new version.");
    if (!submission.commitSha || !submission.checksum || !submission.entry || !submission.deliverableUrl) {
      throw conflict("This submission has no pinned artifact to publish.");
    }
    if (submission.validation.checks.some((check) => check.status === "fail")) {
      throw conflict("This submission failed validation and cannot be published.");
    }

    const pluginRef = db.collection(PLUGINS).doc(submission.pluginId);
    const approvalSnapshot = await tx.get(approvalRef);
    const pluginSnapshot = await tx.get(pluginRef);

    if (approvalSnapshot.exists) {
      throw conflict("You already recorded an approval for this submission.", "duplicate_approval");
    }

    const existing = pluginSnapshot.exists ? mapPlugin(pluginSnapshot.id, pluginSnapshot.data() ?? {}) : null;
    // A different author can never publish over an existing plugin. The owner
    // may publish an update: installs, feature flag and first publish date are kept.
    if (
      existing &&
      existing.submissionId !== submission.id &&
      existing.authorGithubId !== submission.submitterGithubId
    ) {
      throw conflict("Another plugin already uses this id. Reject this submission and ask for a different name.");
    }

    const now = new Date();
    const pluginData = {
      slug: submission.pluginId,
      name: submission.name,
      nameLower: submission.name.toLowerCase(),
      description: submission.description,
      repository: submission.repository,
      source: submission.source,
      repoOwner: submission.repoOwner,
      repoName: submission.repoName,
      defaultBranch: submission.defaultBranch,
      authorId: submission.submitterUid,
      authorGithubId: submission.submitterGithubId,
      authorUsername: submission.submitterUsername,
      authorAvatarUrl: submission.submitterAvatarUrl ?? null,
      version: submission.version,
      entry: submission.entry,
      commitSha: submission.commitSha,
      checksum: submission.checksum,
      sizeBytes: submission.sizeBytes,
      permissions: submission.permissions,
      manifest: submission.manifest,
      screenshotUrl: submission.screenshotUrl ?? null,
      downloadUrl: submission.deliverableUrl,
      downloads: existing?.downloads ?? 0,
      dailyDownloads: existing?.dailyDownloads ?? {},
      status: "published",
      featured: existing?.featured ?? false,
      approvedBy: options.reviewer.uid,
      approvedByUsername: options.reviewer.username,
      approvedByGithubId: options.reviewer.githubId,
      approvedAt: now,
      suspendedAt: null,
      suspendedBy: null,
      suspensionReason: null,
      submissionId: submission.id,
      keywords: buildKeywords(
        submission.name,
        submission.description,
        submission.submitterUsername,
        submission.permissions.join(" "),
      ),
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
      publishedAt: existing?.publishedAt ?? now,
    };

    const plugin = mapPlugin(submission.pluginId, pluginData);
    const updatedSubmission: SubmissionRecord = {
      ...submission,
      status: "approved",
      decidedAt: now,
      decidedBy: options.reviewer.username,
      reviewMessage: note,
      updatedAt: now,
    };
    const approval: ApprovalRecord = {
      id: approvalRef.id,
      submissionId: submission.id,
      pluginId: submission.pluginId,
      decision: "approve",
      reviewerUid: options.reviewer.uid,
      reviewerGithubId: options.reviewer.githubId,
      reviewerUsername: options.reviewer.username,
      reason: note,
      commitSha: submission.commitSha,
      createdAt: now,
    };

    tx.set(pluginRef, pluginData, { merge: true });
    tx.update(submissionRef, {
      status: "approved",
      decidedAt: now,
      decidedBy: options.reviewer.username,
      reviewMessage: note,
      updatedAt: now,
    });
    tx.set(approvalRef, {
      submissionId: approval.submissionId,
      pluginId: approval.pluginId,
      decision: approval.decision,
      reviewerUid: approval.reviewerUid,
      reviewerGithubId: approval.reviewerGithubId,
      reviewerUsername: approval.reviewerUsername,
      reason: approval.reason,
      commitSha: approval.commitSha,
      createdAt: now,
    });
    tx.set(auditRef, {
      action: "submission.approve",
      actorUid: options.reviewer.uid,
      actorGithubId: options.reviewer.githubId,
      actorUsername: options.reviewer.username,
      targetType: "submission",
      targetId: submission.id,
      summary: `Published ${submission.name} at ${submission.commitSha.slice(0, 7)}`,
      metadata: { pluginId: submission.pluginId, commitSha: submission.commitSha, checksum: submission.checksum },
      createdAt: now,
    });

    return { plugin, submission: updatedSubmission, approval };
  });
}

async function declineSubmission(options: {
  submissionId: string;
  reviewer: SessionUser;
  reason?: string;
  decision: "reject" | "request_changes";
}): Promise<ApprovalOutcome> {
  assertReviewer(options.reviewer);

  const db = getDb();
  const submissionRef = db.collection(SUBMISSIONS).doc(options.submissionId);
  const approvalRef = db.collection(APPROVALS).doc(`${options.submissionId}__${options.reviewer.githubId}__${options.decision}`);
  const auditRef = db.collection(AUDIT).doc();
  const reason = reviewMessage(options.reason, true) as string;
  const nextStatus = options.decision === "reject" ? "rejected" : "changes_requested";

  return db.runTransaction(async (tx) => {
    const submissionSnapshot = await tx.get(submissionRef);
    if (!submissionSnapshot.exists) throw notFound("Submission not found.");

    const submission = mapSubmission(submissionSnapshot.id, submissionSnapshot.data() ?? {});
    if (submission.status === "approved") {
      throw conflict("This submission is already published. Suspend the plugin instead.");
    }
    if (submission.status === nextStatus) {
      throw conflict(nextStatus === "rejected" ? "This submission is already rejected." : "Changes were already requested.");
    }

    const approvalSnapshot = await tx.get(approvalRef);
    if (approvalSnapshot.exists) {
      throw conflict("You already recorded this decision for the submission.", "duplicate_decision");
    }

    const now = new Date();
    const approval: ApprovalRecord = {
      id: approvalRef.id,
      submissionId: submission.id,
      pluginId: submission.pluginId,
      decision: options.decision,
      reviewerUid: options.reviewer.uid,
      reviewerGithubId: options.reviewer.githubId,
      reviewerUsername: options.reviewer.username,
      reason,
      commitSha: submission.commitSha || null,
      createdAt: now,
    };

    tx.update(submissionRef, {
      status: nextStatus,
      decidedAt: now,
      decidedBy: options.reviewer.username,
      reviewMessage: reason,
      updatedAt: now,
    });
    tx.set(approvalRef, {
      submissionId: approval.submissionId,
      pluginId: approval.pluginId,
      decision: approval.decision,
      reviewerUid: approval.reviewerUid,
      reviewerGithubId: approval.reviewerGithubId,
      reviewerUsername: approval.reviewerUsername,
      reason: approval.reason,
      commitSha: approval.commitSha,
      createdAt: now,
    });
    tx.set(auditRef, {
      action: `submission.${options.decision}`,
      actorUid: options.reviewer.uid,
      actorGithubId: options.reviewer.githubId,
      actorUsername: options.reviewer.username,
      targetType: "submission",
      targetId: submission.id,
      summary: `${options.decision === "reject" ? "Rejected" : "Requested changes on"} ${submission.name}`,
      metadata: { pluginId: submission.pluginId },
      createdAt: now,
    });

    return {
      plugin: null as unknown as PluginRecord,
      submission: { ...submission, status: nextStatus, decidedAt: now, decidedBy: options.reviewer.username, reviewMessage: reason, updatedAt: now },
      approval,
    };
  });
}

export function rejectSubmission(options: { submissionId: string; reviewer: SessionUser; reason?: string }) {
  return declineSubmission({ ...options, decision: "reject" });
}

export function requestChanges(options: { submissionId: string; reviewer: SessionUser; reason?: string }) {
  return declineSubmission({ ...options, decision: "request_changes" });
}

export async function suspendPlugin(options: {
  pluginId: string;
  reviewer: SessionUser;
  reason?: string;
}): Promise<PluginRecord> {
  assertReviewer(options.reviewer);
  const reason = reviewMessage(options.reason, true) as string;
  const db = getDb();
  const pluginRef = db.collection(PLUGINS).doc(options.pluginId);
  const auditRef = db.collection(AUDIT).doc();
  const decisionRef = db.collection(APPROVALS).doc();

  return db.runTransaction(async (tx) => {
    const snapshot = await tx.get(pluginRef);
    if (!snapshot.exists) throw notFound("Plugin not found.");
    const plugin = mapPlugin(snapshot.id, snapshot.data() ?? {});
    if (plugin.status === "suspended") throw conflict("This plugin is already suspended.");
    if (plugin.status !== "published") throw conflict("Only published plugins can be suspended.");

    const now = new Date();
    tx.update(pluginRef, {
      status: "suspended",
      suspendedAt: now,
      suspendedBy: options.reviewer.username,
      suspensionReason: reason,
      updatedAt: now,
    });
    tx.set(decisionRef, {
      submissionId: plugin.submissionId,
      pluginId: plugin.id,
      decision: "suspend",
      reviewerUid: options.reviewer.uid,
      reviewerGithubId: options.reviewer.githubId,
      reviewerUsername: options.reviewer.username,
      reason,
      commitSha: plugin.commitSha,
      createdAt: now,
    });
    tx.set(auditRef, {
      action: "plugin.suspend",
      actorUid: options.reviewer.uid,
      actorGithubId: options.reviewer.githubId,
      actorUsername: options.reviewer.username,
      targetType: "plugin",
      targetId: plugin.id,
      summary: `Suspended ${plugin.name}`,
      metadata: { reason },
      createdAt: now,
    });

    return { ...plugin, status: "suspended" as const, suspendedAt: now, suspendedBy: options.reviewer.username, suspensionReason: reason, updatedAt: now };
  });
}

export async function unsuspendPlugin(options: { pluginId: string; reviewer: SessionUser }): Promise<PluginRecord> {
  assertReviewer(options.reviewer);
  const db = getDb();
  const pluginRef = db.collection(PLUGINS).doc(options.pluginId);
  const auditRef = db.collection(AUDIT).doc();

  return db.runTransaction(async (tx) => {
    const snapshot = await tx.get(pluginRef);
    if (!snapshot.exists) throw notFound("Plugin not found.");
    const plugin = mapPlugin(snapshot.id, snapshot.data() ?? {});
    if (plugin.status !== "suspended") throw conflict("This plugin is not suspended.");

    const now = new Date();
    tx.update(pluginRef, {
      status: "published",
      suspendedAt: null,
      suspendedBy: null,
      suspensionReason: null,
      updatedAt: now,
    });
    tx.set(auditRef, {
      action: "plugin.unsuspend",
      actorUid: options.reviewer.uid,
      actorGithubId: options.reviewer.githubId,
      actorUsername: options.reviewer.username,
      targetType: "plugin",
      targetId: plugin.id,
      summary: `Restored ${plugin.name}`,
      createdAt: now,
    });

    return { ...plugin, status: "published" as const, suspendedAt: null, suspendedBy: null, suspensionReason: null, updatedAt: now };
  });
}

export async function setPluginFeatured(options: {
  pluginId: string;
  reviewer: SessionUser;
  featured: boolean;
}): Promise<PluginRecord> {
  assertReviewer(options.reviewer);
  const db = getDb();
  const pluginRef = db.collection(PLUGINS).doc(options.pluginId);
  const featuredRef = db.collection(FEATURED).doc(options.pluginId);
  const auditRef = db.collection(AUDIT).doc();

  return db.runTransaction(async (tx) => {
    const snapshot = await tx.get(pluginRef);
    if (!snapshot.exists) throw notFound("Plugin not found.");
    const plugin = mapPlugin(snapshot.id, snapshot.data() ?? {});
    if (plugin.status !== "published") throw conflict("Only published plugins can be featured.");

    const now = new Date();
    if (options.featured) {
      tx.set(featuredRef, {
        pluginId: plugin.id,
        featuredBy: options.reviewer.username,
        featuredAt: now,
      });
    } else {
      tx.delete(featuredRef);
    }
    tx.update(pluginRef, { featured: options.featured, updatedAt: now });
    tx.set(auditRef, {
      action: options.featured ? "plugin.feature" : "plugin.unfeature",
      actorUid: options.reviewer.uid,
      actorGithubId: options.reviewer.githubId,
      actorUsername: options.reviewer.username,
      targetType: "plugin",
      targetId: plugin.id,
      summary: `${options.featured ? "Featured" : "Unfeatured"} ${plugin.name}`,
      createdAt: now,
    });

    return { ...plugin, featured: options.featured, updatedAt: now };
  });
}
