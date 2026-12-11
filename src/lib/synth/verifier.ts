export interface QuoteVerificationResult {
  isVerified: boolean;
  matchType: "exact" | "normalized" | "token_window" | "unverified";
  excerptContext: string | null;
}

function normalizeForMatch(text: string): string {
  return text
    .toLowerCase()
    // Rejoin hyphenated PDF line breaks (e.g. "metho-\ndology" -> "methodology")
    .replace(/-\s*\n\s*/g, "")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[^a-z0-9%.,'"\-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Deterministic post-LLM verification: checks whether an extracted verbatimQuote
 * actually appears inside the provided source text (full text or abstract).
 */
export function verifyVerbatimQuote(
  quote: string | null | undefined,
  sourceText: string | null | undefined,
): QuoteVerificationResult {
  const cleanQuote = quote?.trim() ?? "";
  const cleanSource = sourceText?.trim() ?? "";
  if (!cleanQuote || cleanQuote.length < 12 || !cleanSource) {
    return { isVerified: false, matchType: "unverified", excerptContext: null };
  }

  // 1. Direct case-insensitive substring check
  const lowerSource = cleanSource.toLowerCase();
  const lowerQuote = cleanQuote.toLowerCase();
  const directIdx = lowerSource.indexOf(lowerQuote);
  if (directIdx !== -1) {
    const start = Math.max(0, directIdx - 80);
    const end = Math.min(cleanSource.length, directIdx + cleanQuote.length + 80);
    return {
      isVerified: true,
      matchType: "exact",
      excerptContext: cleanSource.slice(start, end).trim(),
    };
  }

  // 2. Normalized substring check (handles PDF whitespace/line-wrap hyphens)
  const normSource = normalizeForMatch(cleanSource);
  const normQuote = normalizeForMatch(cleanQuote);
  if (normQuote.length >= 12) {
    const normIdx = normSource.indexOf(normQuote);
    if (normIdx !== -1) {
      const start = Math.max(0, normIdx - 80);
      const end = Math.min(normSource.length, normIdx + normQuote.length + 80);
      return {
        isVerified: true,
        matchType: "normalized",
        excerptContext: normSource.slice(start, end).trim(),
      };
    }
  }

  // 3. Sliding token-overlap check (allows minor punctuation/OCR differences, >= 85% sequential token match)
  const quoteTokens = normQuote.split(" ").filter((t) => t.length > 1);
  if (quoteTokens.length >= 5) {
    const sourceTokens = normSource.split(" ");
    const windowSize = Math.min(sourceTokens.length, quoteTokens.length + 4);
    const quoteTokenSet = new Set(quoteTokens);

    for (let i = 0; i <= sourceTokens.length - quoteTokens.length; i++) {
      let hits = 0;
      for (let j = i; j < i + windowSize && j < sourceTokens.length; j++) {
        if (quoteTokenSet.has(sourceTokens[j])) hits++;
      }
      if (hits / quoteTokens.length >= 0.85) {
        const excerpt = sourceTokens
          .slice(Math.max(0, i - 10), Math.min(sourceTokens.length, i + windowSize + 10))
          .join(" ");
        return {
          isVerified: true,
          matchType: "token_window",
          excerptContext: excerpt,
        };
      }
    }
  }

  return { isVerified: false, matchType: "unverified", excerptContext: null };
}
