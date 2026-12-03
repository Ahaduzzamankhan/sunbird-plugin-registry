import type { PluginRecord, PluginResource, SubmissionRecord } from "@/lib/types";
import { downloadStats } from "@/lib/plugins/repository";
import { absoluteUrl } from "@/lib/utils";

export function serializePlugin(plugin: PluginRecord, base: string): PluginResource {
  return {
    id: plugin.id,
    name: plugin.name,
    description: plugin.description,
    version: plugin.version,
    author: {
      username: plugin.authorUsername,
      githubId: plugin.authorGithubId,
      avatarUrl: plugin.authorAvatarUrl ?? null,
    },
    repository: plugin.repository,
    source: plugin.source,
    entry: plugin.entry,
    commit: plugin.commitSha,
    checksum: plugin.checksum,
    sizeBytes: plugin.sizeBytes,
    permissions: plugin.permissions,
    screenshotUrl: plugin.screenshotUrl ?? null,
    featured: plugin.featured,
    downloads: downloadStats(plugin),
    installUrl: absoluteUrl(base, `/api/v1/plugins/${plugin.id}/download`),
    artifactUrl: plugin.downloadUrl,
    publishedAt: plugin.publishedAt ? plugin.publishedAt.toISOString() : null,
    updatedAt: plugin.updatedAt.toISOString(),
    status: "published",
  };
}

export function serializeSubmission(submission: SubmissionRecord) {
  return {
    id: submission.id,
    pluginId: submission.pluginId,
    name: submission.name,
    description: submission.description,
    repository: submission.repository,
    source: submission.source,
    version: submission.version,
    entry: submission.entry,
    commit: submission.commitSha,
    checksum: submission.checksum,
    sizeBytes: submission.sizeBytes,
    permissions: submission.permissions,
    screenshotUrl: submission.screenshotUrl ?? null,
    additionalInfo: submission.additionalInfo ?? null,
    status: submission.status,
    submitter: {
      username: submission.submitterUsername,
      githubId: submission.submitterGithubId,
    },
    validation: {
      outcome: submission.validation.outcome,
      checkedAt: submission.validation.checkedAt.toISOString(),
      commit: submission.validation.commitSha,
      checks: submission.validation.checks,
    },
    reviewMessage: submission.reviewMessage ?? null,
    submittedAt: submission.createdAt.toISOString(),
    updatedAt: submission.updatedAt.toISOString(),
    decidedAt: submission.decidedAt ? submission.decidedAt.toISOString() : null,
    decidedBy: submission.decidedBy ?? null,
  };
}
