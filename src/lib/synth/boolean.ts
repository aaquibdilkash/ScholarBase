import type { ConceptBlock, SearchDatabaseTarget } from "./types";

function cleanTerm(raw: string): string {
  return raw.replace(/[\r\n]+/g, " ").replace(/"/g, "").trim();
}

function quoteTerm(term: string, quoteMultiWord = true): string {
  const cleaned = cleanTerm(term);
  if (!cleaned) return "";
  if (quoteMultiWord && /\s/.test(cleaned) && !cleaned.endsWith("*")) {
    return `"${cleaned}"`;
  }
  return cleaned;
}

/**
 * Compile structured PICO / SPIDER / PCC concept blocks into database-specific
 * Boolean search strings so scholars run one reproducible query across OpenAlex
 * and can paste exact native syntax into Scopus, Web of Science, PubMed, and IEEE.
 */
export function compileBooleanQuery(
  blocks: ConceptBlock[],
  target: SearchDatabaseTarget,
): string {
  const activeBlocks = blocks
    .map((block) => ({
      ...block,
      terms: block.terms.map(cleanTerm).filter(Boolean),
    }))
    .filter((block) => block.terms.length > 0);

  if (activeBlocks.length === 0) return "";

  const compiledBlocks = activeBlocks.map((block) => {
    const formattedTerms = block.terms.map((term) => {
      const quoted = quoteTerm(term);
      switch (target) {
        case "PUBMED":
          return `${quoted}[Title/Abstract]`;
        case "IEEE":
          return `"All Metadata":${quoted}`;
        default:
          return quoted;
      }
    });

    const joined = formattedTerms.join(" OR ");
    switch (target) {
      case "SCOPUS":
        return `TITLE-ABS-KEY(${joined})`;
      case "WOS":
        return `TS=(${joined})`;
      default:
        return activeBlocks.length > 1 || formattedTerms.length > 1
          ? `(${joined})`
          : joined;
    }
  });

  return compiledBlocks.join(" AND ");
}

export function compileAllDatabaseQueries(
  blocks: ConceptBlock[],
): Record<SearchDatabaseTarget, string> {
  return {
    OPENALEX: compileBooleanQuery(blocks, "OPENALEX"),
    SCOPUS: compileBooleanQuery(blocks, "SCOPUS"),
    WOS: compileBooleanQuery(blocks, "WOS"),
    PUBMED: compileBooleanQuery(blocks, "PUBMED"),
    IEEE: compileBooleanQuery(blocks, "IEEE"),
  };
}

/**
 * Extract positive highlight terms from concept blocks or raw query text for
 * fast visual scanning inside screening abstracts.
 */
export function extractHighlightKeywords(
  blocks: ConceptBlock[],
  rawQuery?: string,
): string[] {
  const fromBlocks = blocks.flatMap((b) =>
    b.terms.map((t) => cleanTerm(t).replace(/\*$/, "")).filter((t) => t.length >= 2),
  );
  if (fromBlocks.length > 0) {
    return Array.from(new Set(fromBlocks));
  }
  if (!rawQuery) return [];
  const tokens = rawQuery
    .replace(/[()"]/g, " ")
    .split(/\s+/)
    .filter(
      (t) =>
        t.length >= 3 &&
        !/^(AND|OR|NOT|TITLE-ABS-KEY|TS|TI|AB)$/i.test(t),
    );
  return Array.from(new Set(tokens));
}
