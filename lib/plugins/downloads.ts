import { getDb } from "@/lib/firebase/admin";
import { notFound } from "@/lib/errors";
import { dedupeId } from "@/lib/security";
import type { PluginRecord } from "@/lib/types";
import { mapPlugin } from "./repository";
import { recordDailyInstall } from "./stats";

const DOWNLOADS = "downloads";
const PLUGINS = "plugins";

/** One counted install per IP + plugin per window. */
const DEDUPE_WINDOW_MS = 10 * 60 * 1000;
/** Records expire via a Firestore TTL policy on `expiresAt`. */
const RECORD_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export interface InstallResult {
  plugin: PluginRecord;
  counted: boolean;
}

/**
 * Records an install and returns the pinned artifact URL. The counter, the
 * daily activity map and the dedupe record are written in one transaction so
 * counts cannot drift.
 */
export async function recordInstall(options: {
  pluginId: string;
  source: string;
  ipHash: string;
}): Promise<InstallResult> {
  const db = getDb();
  const pluginRef = db.collection(PLUGINS).doc(options.pluginId);
  const bucket = Math.floor(Date.now() / DEDUPE_WINDOW_MS) * DEDUPE_WINDOW_MS;
  const dedupeRef = db
    .collection(DOWNLOADS)
    .doc(dedupeId([options.pluginId, options.ipHash, String(bucket)]));

  return db.runTransaction(async (tx) => {
    const snapshot = await tx.get(pluginRef);
    if (!snapshot.exists) throw notFound("Plugin not found.");

    const plugin = mapPlugin(snapshot.id, snapshot.data() ?? {});
    if (plugin.status !== "published") throw notFound("Plugin not found.");

    const existing = await tx.get(dedupeRef);
    if (existing.exists) {
      return { plugin, counted: false };
    }

    const now = new Date();
    const dailyDownloads = recordDailyInstall(plugin.dailyDownloads, now);
    const downloads = plugin.downloads + 1;

    tx.set(dedupeRef, {
      pluginId: plugin.id,
      version: plugin.version,
      commitSha: plugin.commitSha,
      source: options.source,
      ipHash: options.ipHash,
      createdAt: now,
      expiresAt: new Date(now.getTime() + RECORD_TTL_MS),
    });
    tx.update(pluginRef, { downloads, dailyDownloads });

    return { plugin: { ...plugin, downloads, dailyDownloads }, counted: true };
  });
}
