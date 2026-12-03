import { DAILY_RETENTION_DAYS, TRENDING_PERIOD_DAYS } from "@/lib/constants";

/** UTC day key used for download counters: YYYY-MM-DD. */
export function dayKey(date: Date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

export function daysAgo(days: number, from: Date = new Date()): Date {
  const date = new Date(from);
  date.setUTCDate(date.getUTCDate() - days);
  return date;
}

/** Sum of recorded installs in the last `days` UTC days. */
export function sumRecentDays(daily: Record<string, number> | undefined, days: number): number {
  if (!daily) return 0;
  let total = 0;
  const today = new Date();
  for (let offset = 0; offset < days; offset += 1) {
    const key = dayKey(daysAgo(offset, today));
    total += daily[key] ?? 0;
  }
  return total;
}

/** Trending score: installs in the trailing window. Simple and documented. */
export function trendingScore(plugin: { dailyDownloads?: Record<string, number> }): number {
  return sumRecentDays(plugin.dailyDownloads, TRENDING_PERIOD_DAYS);
}

/** Sorted install activity for the last `days`, oldest first. */
export function downloadSeries(daily: Record<string, number> | undefined, days = 14): { date: string; count: number }[] {
  const out: { date: string; count: number }[] = [];
  const today = new Date();
  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const date = daysAgo(offset, today);
    const key = dayKey(date);
    out.push({ date: key, count: daily?.[key] ?? 0 });
  }
  return out;
}

/** Drop counters older than the retention window so documents stay small. */
export function pruneDaily(
  daily: Record<string, number> | undefined,
  retentionDays = DAILY_RETENTION_DAYS,
  now: Date = new Date(),
): Record<string, number> {
  const cutoff = dayKey(daysAgo(retentionDays, now));
  const next: Record<string, number> = {};
  for (const [key, value] of Object.entries(daily ?? {})) {
    if (key >= cutoff) next[key] = value;
  }
  return next;
}

export function recordDailyInstall(
  daily: Record<string, number> | undefined,
  now: Date = new Date(),
): Record<string, number> {
  const pruned = pruneDaily(daily, DAILY_RETENTION_DAYS, now);
  const key = dayKey(now);
  pruned[key] = (pruned[key] ?? 0) + 1;
  return pruned;
}
