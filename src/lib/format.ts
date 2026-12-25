/**
 * Number and unit formatting shared by the publishing surfaces.
 *
 * One implementation so a file advertised as "24.1 MB" in the submission form,
 * the archive list, and a manuscript timeline is the same number everywhere.
 */

/** Human-readable byte size, capped at MB so a 25 MB PDF reads as "24.1 MB". */
export function formatFileSize(bytes: number | null | undefined): string | null {
  if (!bytes || bytes <= 0) return null;
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Exam paper chip label: session plus year, falling back to whichever exists.
 *
 * `session` is human text like "9 July" and `year` is stored separately, so
 * showing only the session hides the year ("9 July" instead of "9 July 2022").
 * If the session already contains the year, it is not repeated.
 */
export function formatPaperSessionLabel(paper: {
  title: string;
  year?: number | null;
  session?: string | null;
}): string {
  const session = paper.session?.trim();
  const year = paper.year ? String(paper.year) : null;
  if (session) {
    const hasYear = /\b(19|20)\d{2}\b/.test(session);
    if (!hasYear && year) return `${session} ${year}`;
    return session;
  }
  return year ?? paper.title;
}

const PAPER_TITLE_JUNK_SUFFIX =
  /\s*[-–—|]?\s*Question\s+Paper\s+PDF(?:\s*\(\s*Free\s+Download\s*\))?\s*/gi;

/**
 * Strips scraped SEO suffixes (e.g. "Question Paper PDF (Free Download)") and
 * ensures a paper title always includes its exam year when available, without
 * duplicating years already present in the title string.
 */
export function formatPaperTitle(paper: {
  title: string;
  year?: number | null;
}): string {
  const title = paper.title
    .replace(PAPER_TITLE_JUNK_SUFFIX, " ")
    .replace(/\s{2,}/g, " ")
    .trim();
  if (!paper.year) return title;
  if (/\b(19|20)\d{2}\b/.test(title)) return title;
  return `${title} ${paper.year}`;
}
