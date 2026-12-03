import { parseRepositoryUrl } from "@/lib/github/url";

export interface SubmissionFields {
  name: string;
  description: string;
  repository: string;
  version?: string;
  screenshotUrl?: string;
  additionalInfo?: string;
  githubAccessToken?: string;
}

export interface FieldError {
  field: string;
  message: string;
}

export type ValidationOutcome =
  | { ok: true; value: SubmissionFields }
  | { ok: false; errors: FieldError[] };

const NAME_PATTERN = /^[\p{L}\p{N}][\p{L}\p{N} ._&'()+-]*$/u;
const VERSION_PATTERN = /^v?\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]{1,20})?$/;

function asString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

export function validateSubmissionInput(input: unknown): ValidationOutcome {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { ok: false, errors: [{ field: "body", message: "Send a JSON object." }] };
  }

  const record = input as Record<string, unknown>;
  const errors: FieldError[] = [];

  const name = asString(record.name);
  if (name.length < 3 || name.length > 60) {
    errors.push({ field: "name", message: "Use between 3 and 60 characters." });
  } else if (!NAME_PATTERN.test(name)) {
    errors.push({ field: "name", message: "Use letters, numbers, spaces and . _ & ' ( ) + -" });
  } else if (/\s{2,}/.test(name)) {
    errors.push({ field: "name", message: "Remove repeated spaces." });
  }

  const description = asString(record.description);
  if (description.length < 20 || description.length > 500) {
    errors.push({ field: "description", message: "Use between 20 and 500 characters." });
  }

  const repositoryInput = asString(record.repository);
  if (!repositoryInput) {
    errors.push({ field: "repository", message: "Enter the repository URL." });
  }

  const version = asString(record.version);
  if (version && !VERSION_PATTERN.test(version)) {
    errors.push({ field: "version", message: "Use a version like 1.2.3." });
  }

  const screenshotInput = asString(record.screenshotUrl);
  if (screenshotInput) {
    if (screenshotInput.length > 500) {
      errors.push({ field: "screenshotUrl", message: "Keep the URL under 500 characters." });
    } else {
      try {
        const url = new URL(screenshotInput);
        const host = url.hostname.toLowerCase();
        const isPrivate =
          host === "localhost" ||
          host.endsWith(".local") ||
          host.endsWith(".internal") ||
          /^\d{1,3}(\.\d{1,3}){3}$/.test(host) ||
          host.includes(":");
        if (url.protocol !== "https:") {
          errors.push({ field: "screenshotUrl", message: "Screenshots must be served over https." });
        } else if (isPrivate || !host.includes(".")) {
          errors.push({ field: "screenshotUrl", message: "Use a public https image URL." });
        } else if (url.username || url.password) {
          errors.push({ field: "screenshotUrl", message: "Remove credentials from the URL." });
        }
      } catch {
        errors.push({ field: "screenshotUrl", message: "That is not a valid URL." });
      }
    }
  }

  const additionalInfo = asString(record.additionalInfo);
  if (additionalInfo.length > 2000) {
    errors.push({ field: "additionalInfo", message: "Keep additional information under 2000 characters." });
  }

  const githubAccessToken = asString(record.githubAccessToken);
  if (githubAccessToken && githubAccessToken.length > 4096) {
    errors.push({ field: "githubAccessToken", message: "Unexpected token length." });
  }

  if (errors.length > 0) return { ok: false, errors };

  return {
    ok: true,
    value: {
      name,
      description,
      repository: repositoryInput,
      version: version || undefined,
      screenshotUrl: screenshotInput || undefined,
      additionalInfo: additionalInfo || undefined,
      githubAccessToken: githubAccessToken || undefined,
    },
  };
}

export function validateVersion(version: string): boolean {
  return VERSION_PATTERN.test(version);
}

export function repositoryProblem(input: string): string | null {
  const parsed = parseRepositoryUrl(input);
  return parsed.ok ? null : parsed.error;
}
