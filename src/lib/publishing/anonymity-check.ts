/**
 * Checks whether a manuscript PDF filename might expose an author's name under
 * double-blind review so editors can catch leaks before forwarding files.
 */
export function findBlindFilenameLeaks(
  fileNames: readonly string[],
  authorNames: readonly (string | null | undefined)[],
): string[] {
  const tokens = new Set<string>();
  for (const rawName of authorNames) {
    if (!rawName) continue;
    for (const part of rawName.split(/\s+/)) {
      const cleaned = part.replace(/[^a-zA-Z0-9]/g, "").toLowerCase();
      if (cleaned.length >= 4) tokens.add(cleaned);
    }
  }
  if (tokens.size === 0) return [];

  const leaks: string[] = [];
  for (const fileName of fileNames) {
    const normalized = fileName.replace(/[^a-zA-Z0-9]/g, "").toLowerCase();
    for (const token of tokens) {
      if (normalized.includes(token)) {
        leaks.push(fileName);
        break;
      }
    }
  }
  return leaks;
}
