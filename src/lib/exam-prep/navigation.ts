/**
 * Safe internal `returnTo` helpers for Learning Zone sub-pages so Back and
 * Cancel links preserve active filters, tabs, or a CBT Scorecard without
 * introducing an open-redirect surface.
 */
const MAX_RETURN_TO_LENGTH = 240;

export function sanitizeLearnReturnTo(raw?: string | null): string | null {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (trimmed.length > MAX_RETURN_TO_LENGTH) return null;
  if (!trimmed.startsWith("/learn")) return null;
  if (trimmed.startsWith("//") || /[\r\n]/.test(trimmed)) return null;
  const nextChar = trimmed[6];
  if (nextChar !== undefined && nextChar !== "/" && nextChar !== "?") {
    return null;
  }

  // Strip any nested `returnTo` query parameter so crawlers bouncing between
  // paper <-> question links cannot build infinitely deep unique URLs that
  // bypass edge caching and overwhelm origin SSR.
  const queryStart = trimmed.indexOf("?");
  if (queryStart === -1) return trimmed;

  const basePath = trimmed.slice(0, queryStart);
  const params = new URLSearchParams(trimmed.slice(queryStart + 1));
  if (!params.has("returnTo")) return trimmed;

  params.delete("returnTo");
  const rest = params.toString();
  return rest ? `${basePath}?${rest}` : basePath;
}

export function withReturnTo(href: string, returnTo?: string | null): string {
  const safe = sanitizeLearnReturnTo(returnTo);
  if (!safe) return href;
  const sep = href.includes("?") ? "&" : "?";
  return `${href}${sep}returnTo=${encodeURIComponent(safe)}`;
}

export function resolveLearnBackLink(
  returnTo: string | null | undefined,
  fallbackHref: string,
  fallbackLabel: string,
): { href: string; label: string } {
  const safe = sanitizeLearnReturnTo(returnTo);
  if (!safe) return { href: fallbackHref, label: fallbackLabel };

  if (safe.startsWith("/learn/mock/attempt/")) {
    return { href: safe, label: "Back to Scorecard" };
  }
  if (safe.startsWith("/learn/papers/")) {
    return { href: safe, label: "Back to Paper" };
  }
  if (safe.startsWith("/learn/subjects/")) {
    return { href: safe, label: "Back to Subject Syllabus" };
  }

  const queryStart = safe.indexOf("?");
  if (queryStart !== -1) {
    const tab = new URLSearchParams(safe.slice(queryStart + 1)).get("tab");
    if (tab === "mocks") return { href: safe, label: "Back to CBT Mocks" };
    if (tab === "leaderboards") {
      return { href: safe, label: "Back to Leaderboards" };
    }
    if (tab === "trending") return { href: safe, label: "Back to Trending" };
  }

  return { href: safe, label: "Back to Question Bank" };
}
