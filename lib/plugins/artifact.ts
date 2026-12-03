import { createHash } from "node:crypto";
import type { PluginManifest, ValidationCheck } from "@/lib/types";
import { isJavaScriptPath, isTypeScriptPath } from "@/lib/github/url";

export const ALLOWED_PERMISSIONS = ["gateway", "discord", "http", "messages", "hooks"] as const;

export function sha256Hex(data: string | Buffer): string {
  return createHash("sha256").update(data).digest("hex");
}

export function checksumOf(data: string | Buffer): string {
  return `sha256:${sha256Hex(data)}`;
}

export interface HeaderMetadata {
  description?: string;
  version?: string;
  author?: string;
  permissions?: string[];
  minSunbird?: string;
  enabled?: boolean;
}

/**
 * Sunbird plugin files carry metadata in leading `// @key value` comments.
 * The registry reads them as a fallback when no sunbird.plugin.json exists.
 */
export function parseHeaderMetadata(source: string): HeaderMetadata {
  const head = source.slice(0, 8_192).split(/\r?\n/).slice(0, 60);
  const meta: HeaderMetadata = {};

  for (const line of head) {
    const match = /^\s*\/\/\s*@([a-zA-Z][\w-]*)\s*(.*)$/.exec(line);
    if (!match) continue;
    const key = match[1].toLowerCase();
    const value = match[2].trim();
    if (!value) continue;

    switch (key) {
      case "description":
        meta.description = value.slice(0, 500);
        break;
      case "version":
        meta.version = value.slice(0, 40);
        break;
      case "author":
        meta.author = value.slice(0, 100);
        break;
      case "permissions":
        meta.permissions = value
          .split(/[,\s]+/)
          .map((entry) => entry.trim().toLowerCase())
          .filter(Boolean)
          .slice(0, 10);
        break;
      case "min-sunbird":
        meta.minSunbird = value.slice(0, 40);
        break;
      case "enabled":
        meta.enabled = value.toLowerCase() !== "false";
        break;
      default:
        break;
    }
  }

  return meta;
}

export function manifestFromHeader(header: HeaderMetadata): PluginManifest | null {
  if (!header.description && !header.version && !header.author && !header.permissions?.length) {
    return null;
  }
  return {
    description: header.description,
    version: header.version,
    author: header.author,
    permissions: header.permissions,
    minSunbird: header.minSunbird,
    source: "header",
  };
}

export interface ManifestParseResult {
  manifest: PluginManifest | null;
  check: ValidationCheck;
}

/** Validate sunbird.plugin.json without executing anything from the repository. */
export function parseManifest(raw: string | null): ManifestParseResult {
  if (raw === null) {
    return {
      manifest: null,
      check: {
        id: "manifest",
        label: "sunbird.plugin.json",
        status: "warn",
        detail: "No manifest found. Metadata is read from the plugin file header instead.",
      },
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return {
      manifest: null,
      check: {
        id: "manifest",
        label: "sunbird.plugin.json",
        status: "fail",
        detail: "sunbird.plugin.json is not valid JSON.",
      },
    };
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return {
      manifest: null,
      check: {
        id: "manifest",
        label: "sunbird.plugin.json",
        status: "fail",
        detail: "sunbird.plugin.json must contain a JSON object.",
      },
    };
  }

  const record = parsed as Record<string, unknown>;
  const problems: string[] = [];

  const stringField = (key: string): string | undefined => {
    const value = record[key];
    if (value === undefined || value === null) return undefined;
    if (typeof value !== "string") {
      problems.push(`${key} must be a string`);
      return undefined;
    }
    return value.trim().slice(0, 500) || undefined;
  };

  let permissions: string[] | undefined;
  if (record.permissions !== undefined && record.permissions !== null) {
    if (!Array.isArray(record.permissions) || record.permissions.some((item) => typeof item !== "string")) {
      problems.push("permissions must be an array of strings");
    } else {
      permissions = (record.permissions as string[])
        .map((entry) => entry.trim().toLowerCase())
        .filter(Boolean)
        .slice(0, 10);
    }
  }

  const manifest: PluginManifest = {
    name: stringField("name"),
    id: stringField("id"),
    description: stringField("description"),
    version: stringField("version"),
    author: stringField("author"),
    entry: stringField("entry"),
    permissions,
    minSunbird: stringField("minSunbird") ?? stringField("min-sunbird"),
    source: "manifest",
  };

  const unknownPermissions = (permissions ?? []).filter(
    (permission) => !ALLOWED_PERMISSIONS.includes(permission as (typeof ALLOWED_PERMISSIONS)[number]),
  );
  if (unknownPermissions.length > 0) {
    problems.push(`unknown permission(s): ${unknownPermissions.join(", ")}`);
  }

  if (problems.length > 0) {
    return {
      manifest,
      check: {
        id: "manifest",
        label: "sunbird.plugin.json",
        status: "warn",
        detail: `Manifest read with warnings: ${problems.join("; ")}.`,
      },
    };
  }

  return {
    manifest,
    check: {
      id: "manifest",
      label: "sunbird.plugin.json",
      status: "pass",
      detail: "Manifest found and valid.",
    },
  };
}

export interface ArtifactValidationInput {
  content: string;
  path: string;
  sizeBytes: number;
  maxBytes: number;
}

export interface ArtifactValidation {
  checks: ValidationCheck[];
  permissions: string[];
  header: HeaderMetadata;
}

/** Quick syntactic check that parses but never executes plugin code. */
function checkSyntax(source: string): ValidationCheck {
  const moduleSyntax =
    /(^|\n)\s*(import\s+[\w{*"']|export\s+(default|const|let|var|function|class|\{))/.test(source) ||
    /\bimport\.meta\b/.test(source);

  try {
    // Function bodies are compiled, never invoked.
    new Function(`"use strict";\n${source}`);
    return {
      id: "artifact-syntax",
      label: "JavaScript syntax",
      status: "pass",
      detail: "Parses as a classic JavaScript script.",
    };
  } catch (error) {
    const message = (error as Error).message;
    if (moduleSyntax) {
      return {
        id: "artifact-syntax",
        label: "JavaScript syntax",
        status: "warn",
        detail: "ES module syntax detected; full parse requires a module context.",
      };
    }
    return {
      id: "artifact-syntax",
      label: "JavaScript syntax",
      status: "fail",
      detail: `Not valid JavaScript (${message}). Compile TypeScript before committing the bundle.`,
    };
  }
}

export function validateArtifact(input: ArtifactValidationInput): ArtifactValidation {
  const checks: ValidationCheck[] = [];
  const header = parseHeaderMetadata(input.content);

  if (isTypeScriptPath(input.path)) {
    checks.push({
      id: "artifact-type",
      label: "Artifact type",
      status: "fail",
      detail: "TypeScript sources cannot be installed. Commit a compiled .js file under dist/.",
    });
  } else if (!isJavaScriptPath(input.path)) {
    checks.push({
      id: "artifact-type",
      label: "Artifact type",
      status: "fail",
      detail: `Expected a .js file under dist/, found ${input.path}.`,
    });
  } else {
    checks.push({
      id: "artifact-type",
      label: "Artifact type",
      status: "pass",
      detail: input.path,
    });
  }

  if (input.sizeBytes <= 0 || input.content.trim().length === 0) {
    checks.push({
      id: "artifact-size",
      label: "File size",
      status: "fail",
      detail: "The artifact is empty.",
    });
  } else if (input.sizeBytes > input.maxBytes) {
    checks.push({
      id: "artifact-size",
      label: "File size",
      status: "fail",
      detail: `Artifact is ${input.sizeBytes} bytes; the limit is ${input.maxBytes} bytes.`,
    });
  } else {
    checks.push({
      id: "artifact-size",
      label: "File size",
      status: "pass",
      detail: `${input.sizeBytes} bytes.`,
    });
  }

  if (input.content.includes("\u0000")) {
    checks.push({
      id: "artifact-text",
      label: "Content",
      status: "fail",
      detail: "Artifact contains binary data; plugins must be plain JavaScript text.",
    });
  } else {
    checks.push({
      id: "artifact-text",
      label: "Content",
      status: "pass",
      detail: "Plain UTF-8 text.",
    });
  }

  if (input.sizeBytes > 0) {
    checks.push(checkSyntax(input.content));
  }

  const permissions = header.permissions ?? [];
  const unknown = permissions.filter(
    (permission) => !ALLOWED_PERMISSIONS.includes(permission as (typeof ALLOWED_PERMISSIONS)[number]),
  );
  if (permissions.length > 0) {
    checks.push({
      id: "artifact-permissions",
      label: "Declared permissions",
      status: unknown.length > 0 ? "warn" : "pass",
      detail:
        unknown.length > 0
          ? `Unrecognised permission(s): ${unknown.join(", ")}.`
          : permissions.join(", "),
    });
  }

  return { checks, permissions, header };
}
