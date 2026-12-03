import { conflict, validationFailed } from "@/lib/errors";
import { getDb } from "@/lib/firebase/admin";
import { inspectRepository, type InspectionResult } from "@/lib/github/inspect";
import { buildKeywords, slugify } from "@/lib/plugins/naming";
import { findOpenSubmissionForRepository, getPlugin, mapSubmission } from "@/lib/plugins/repository";
import { MAX_PENDING_SUBMISSIONS } from "@/lib/config";
import { countOpenSubmissions } from "@/lib/plugins/repository";
import type { SessionUser, SubmissionRecord, ValidationResult } from "@/lib/types";
import { validateSubmissionInput, validateVersion } from "./validation";

const SUBMISSIONS = "submissions";

export interface CreateSubmissionResult {
  submission: SubmissionRecord;
  inspection: InspectionResult;
}

/**
 * The only path that creates submissions. The repository is inspected at a
 * pinned commit, the artifact is checksummed, and nothing from the repository
 * is executed.
 */
export async function createSubmission(user: SessionUser, input: unknown): Promise<CreateSubmissionResult> {
  const parsed = validateSubmissionInput(input);
  if (!parsed.ok) {
    throw validationFailed("Check the highlighted fields.", "invalid_fields", { fields: parsed.errors });
  }
  const fields = parsed.value;

  const open = await countOpenSubmissions(user.uid);
  if (open >= MAX_PENDING_SUBMISSIONS) {
    throw conflict(
      `You already have ${open} submissions awaiting review. Wait for a decision before submitting more.`,
      "too_many_open_submissions",
    );
  }

  const inspection = await inspectRepository({
    repositoryUrl: fields.repository,
    user: { githubId: user.githubId, username: user.username },
    userAccessToken: fields.githubAccessToken ?? null,
  });

  if (!inspection.ok || !inspection.commitSha || !inspection.checksum || !inspection.entry || !inspection.deliverableUrl) {
    throw validationFailed(
      "The repository did not pass inspection. Fix the items below and submit again.",
      "repository_validation_failed",
      { checks: inspection.checks },
    );
  }

  const version = fields.version ?? inspection.manifest?.version ?? inspection.packageVersion ?? "0.0.0";
  if (!validateVersion(version)) {
    throw validationFailed("Version must look like 1.2.3.", "invalid_fields", {
      fields: [{ field: "version", message: "Use a version like 1.2.3." }],
    });
  }

  const pluginId = slugify(fields.name);
  // The same name is allowed when the submitter already owns the plugin: that
  // is how an updated version is reviewed. Anyone else is rejected.
  const existingPlugin = await getPlugin(pluginId);
  if (existingPlugin && existingPlugin.authorGithubId !== user.githubId) {
    throw conflict("A plugin with this name already exists in the catalog.", "plugin_exists");
  }

  const duplicate = await findOpenSubmissionForRepository(inspection.repositoryUrl);
  if (duplicate) {
    throw conflict("This repository already has a submission awaiting review.", "duplicate_repository");
  }

  const pendingWithId = await getDb()
    .collection(SUBMISSIONS)
    .where("pluginId", "==", pluginId)
    .where("status", "==", "pending")
    .limit(1)
    .get();
  if (!pendingWithId.empty) {
    throw conflict("A submission with this name is already awaiting review.", "plugin_exists");
  }

  const outcome = inspection.checks.some((check) => check.status === "fail")
    ? "failed"
    : inspection.checks.some((check) => check.status === "warn")
      ? "warnings"
      : "passed";

  const validation: ValidationResult = {
    outcome,
    checkedAt: new Date(),
    commitSha: inspection.commitSha,
    checks: inspection.checks,
  };

  const now = new Date();
  const reference = getDb().collection(SUBMISSIONS).doc();

  const data = {
    pluginId,
    name: fields.name,
    description: fields.description,
    repository: inspection.repositoryUrl,
    source: inspection.source,
    repoOwner: inspection.owner,
    repoName: inspection.repoName,
    defaultBranch: inspection.defaultBranch,
    additionalInfo: fields.additionalInfo ?? null,
    screenshotUrl: fields.screenshotUrl ?? null,
    version: version.replace(/^v/, ""),
    entry: inspection.entry,
    commitSha: inspection.commitSha,
    checksum: inspection.checksum,
    sizeBytes: inspection.sizeBytes,
    permissions: inspection.permissions,
    manifest: inspection.manifest,
    deliverableUrl: inspection.deliverableUrl,
    submitterUid: user.uid,
    submitterGithubId: user.githubId,
    submitterUsername: user.username,
    submitterAvatarUrl: user.avatarUrl ?? null,
    status: "pending",
    validation,
    keywords: buildKeywords(fields.name, fields.description, user.username, inspection.permissions.join(" ")),
    reviewMessage: null,
    decidedAt: null,
    decidedBy: null,
    createdAt: now,
    updatedAt: now,
  };

  await reference.set(data);

  return {
    submission: mapSubmission(reference.id, data),
    inspection,
  };
}
