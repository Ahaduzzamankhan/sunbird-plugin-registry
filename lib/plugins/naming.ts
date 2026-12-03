const STOP_WORDS = new Set([
  "a", "an", "and", "are", "as", "at", "be", "by", "for", "from", "in", "into", "is", "it", "its", "of", "on",
  "or", "that", "the", "their", "them", "this", "to", "with", "your", "you", "when", "which", "while", "will",
  "can", "adds", "add", "makes", "make", "shows", "show", "allows", "allow", "your", "plugin", "sunbird",
]);

/** Lowercase, URL-safe identifier. Deterministic so plugin ids stay stable. */
export function slugify(input: string, maxLength = 48): string {
  const slug = input
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, maxLength)
    .replace(/-+$/g, "");
  return slug || "plugin";
}

/**
 * Search tokens stored on the plugin document. Firestore has no full-text
 * search, so the catalog matches whole words via `array-contains`.
 */
export function buildKeywords(...parts: (string | null | undefined)[]): string[] {
  const tokens = new Set<string>();
  for (const part of parts) {
    if (!part) continue;
    for (const raw of part.toLowerCase().split(/[^a-z0-9+#.]+/)) {
      const token = raw.replace(/^[.]+|[.]+$/g, "");
      if (token.length < 2 || token.length > 32) continue;
      if (STOP_WORDS.has(token)) continue;
      tokens.add(token);
      if (tokens.size >= 80) return [...tokens];
    }
  }
  return [...tokens];
}
