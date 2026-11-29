/** Normalize provider output for the plain-text rewriter preview and clipboard. */
export function normalizeRewriteOutput(text: string): string {
  return text
    .replace(/```(?:[\w-]+)?\s*/g, "")
    .replace(/\*\*/g, "")
    .trim();
}
