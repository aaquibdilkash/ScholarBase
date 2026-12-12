import type {
  AbdcTier,
  JournalIndexStatus,
  Quartile,
  WosIndex,
} from "@prisma/client";
import type { PaperCandidate } from "./types";

export type StructuredSummaryEntry = {
  value: string;
  verbatimQuote: string | null;
  isQuoteVerified: boolean;
};

export type StructuredSummaryMap = Record<string, StructuredSummaryEntry>;

const SUMMARY_LABELS: Record<string, string> = {
  methodology: "Methodology & Model",
  tools_software: "Tools & Software",
  dataset_sample: "Dataset & Sample Size",
  key_findings: "Key Findings",
  research_gap: "Limitations & Research Gap",
  theory_framework: "Theoretical Lens",
  constructs: "Variables & Constructs",
  sample_context: "Sample & Context",
  moderators_mediators: "Moderators & Mediators",
};

/**
 * Checks whether a journal carries any quality tier or verified indexing from
 * ScholarBase's `/data` feeds (`ABDC`, `SJR`, `JCR`, `Scopus`, `WoS`).
 */
export function hasRankedJournalQuality(
  tier:
    | {
        abdcRanking?: AbdcTier | null;
        sjrQuartile?: Quartile | null;
        jcrQuartile?: Quartile | null;
        scopusQuartile?: Quartile | null;
        scopusIndexStatus?: JournalIndexStatus | null;
        wosIndex?: WosIndex | null;
      }
    | null
    | undefined,
): boolean {
  if (!tier) return false;
  return Boolean(
    (tier.abdcRanking && tier.abdcRanking !== "NONE") ||
      (tier.sjrQuartile && tier.sjrQuartile !== "NONE") ||
      (tier.jcrQuartile && tier.jcrQuartile !== "NONE") ||
      (tier.scopusQuartile && tier.scopusQuartile !== "NONE") ||
      tier.scopusIndexStatus === "VERIFIED" ||
      (tier.wosIndex && tier.wosIndex !== "NONE"),
  );
}

/**
 * Safely parses `LiteratureWork.structuredSummary` JSON into a typed dictionary.
 */
export function parseStructuredSummary(raw: unknown): StructuredSummaryMap {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const result: StructuredSummaryMap = {};

  for (const [key, item] of Object.entries(raw as Record<string, unknown>)) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const obj = item as Record<string, unknown>;
    const value = typeof obj.value === "string" ? obj.value.trim() : "";
    if (!value) continue;
    result[key] = {
      value,
      verbatimQuote:
        typeof obj.verbatimQuote === "string" && obj.verbatimQuote.trim()
          ? obj.verbatimQuote.trim()
          : null,
      isQuoteVerified: Boolean(obj.isQuoteVerified),
    };
  }

  return result;
}

/**
 * Merges newly extracted columns into an existing `structuredSummary` without
 * letting a narrow custom extraction overwrite previously verified rich fields.
 */
export function mergeStructuredSummaries(
  existingRaw: unknown,
  incoming: StructuredSummaryMap,
): StructuredSummaryMap {
  const merged = parseStructuredSummary(existingRaw);

  for (const [key, nextEntry] of Object.entries(incoming)) {
    const cleanValue = nextEntry.value.trim();
    if (!cleanValue) continue;
    const prev = merged[key];
    if (!prev || nextEntry.isQuoteVerified || !prev.isQuoteVerified) {
      merged[key] = {
        value: cleanValue,
        verbatimQuote: nextEntry.verbatimQuote?.trim() || null,
        isQuoteVerified: nextEntry.isQuoteVerified,
      };
    }
  }

  return merged;
}

export function formatSummaryFieldLabel(key: string): string {
  if (SUMMARY_LABELS[key]) return SUMMARY_LABELS[key];
  return key
    .replace(/_/g, " ")
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

/**
 * Formats an APA 7th-style reference line for one-click citation copy.
 */
export function formatApaCitation(paper: {
  authors: string[];
  publicationYear?: number | null;
  title: string;
  journalName?: string | null;
  doi?: string | null;
}): string {
  const authorsPart =
    paper.authors.length > 0
      ? paper.authors.length <= 3
        ? paper.authors.join(", ")
        : `${paper.authors.slice(0, 3).join(", ")}, et al.`
      : "Unknown Author";
  const yearPart = paper.publicationYear ? `(${paper.publicationYear}).` : "(n.d.).";
  const cleanTitle = paper.title.trim().replace(/\.$/, "");
  const journalPart = paper.journalName ? ` ${paper.journalName.trim().replace(/\.$/, "")}.` : "";
  const doiClean = paper.doi?.replace(/^https?:\/\/(dx\.)?doi\.org\//i, "").trim();
  const doiPart = doiClean ? ` https://doi.org/${doiClean}` : "";

  return `${authorsPart} ${yearPart} ${cleanTitle}.${journalPart}${doiPart}`.trim();
}

export function getCandidateExternalUrl(candidate: {
  landingUrl?: string | null;
  doi?: string | null;
}): string | null {
  if (candidate.landingUrl?.trim()) return candidate.landingUrl.trim();
  const cleanDoi = candidate.doi?.replace(/^https?:\/\/(dx\.)?doi\.org\//i, "").trim();
  return cleanDoi ? `https://doi.org/${cleanDoi}` : null;
}

export function toImportCandidatePayload(p: PaperCandidate) {
  return {
    openAlexId: p.openAlexId,
    doi: p.doi,
    title: p.title,
    authors: p.authors,
    publicationYear: p.publicationYear,
    abstract: p.abstract,
    journalName: p.journalName,
    journalIssn: p.journalIssn,
    oaPdfUrl: p.oaPdfUrl,
    landingUrl: p.landingUrl,
    citationCount: p.citationCount,
    referencedCount: p.referencedCount,
    referencedWorks: p.referencedWorks,
    journalTier: p.journalTier
      ? {
          journalId: p.journalTier.journalId,
          abdcRanking: p.journalTier.abdcRanking,
          scopusQuartile: p.journalTier.scopusQuartile,
          wosIndex: p.journalTier.wosIndex,
          jcrImpactFactor: p.journalTier.jcrImpactFactor,
        }
      : null,
  };
}
