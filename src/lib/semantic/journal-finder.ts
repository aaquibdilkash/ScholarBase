import { Prisma } from "@prisma/client";

import prisma from "@/lib/db";
import { JOURNAL_FINDER_RESULT_LIMIT } from "@/constants/journal-finder";
import { buildJournalFilterSql } from "@/lib/list-filters/journal-sql";

import {
  averageEmbeddingVectors,
  splitTextIntoChunks,
} from "./chunks";
import { embedTexts } from "./model";
import { toVectorLiteral } from "./vector";

export type JournalFinderMatch = {
  id: string;
  title: string;
  publisher: string | null;
  website: string | null;
  about: string | null;
  subjectArea: string | null;
  openAlexDoajListed: boolean | null;
  doajSubjects: string | null;
  doajKeywords: string | null;
  doajHasApc: boolean | null;
  doajApcAmount: string | null;
  scopusIndexStatus: string;
  scopusDataVersion: string | null;
  scopusSubjectAreas: string[];
  abdcRanking: string;
  abdcYear: number | null;
  jcrImpactFactor: number | null;
  jcrYear: number | null;
  jcrQuartile: string;
  jcrDisciplines: string[];
  wosCategories: string[];
  sjrScore: number | null;
  sjrYear: number | null;
  sjrQuartile: string;
  scimagoCategories: string[];
  scimagoAreas: string[];
  similarity?: number;
  matchReason?: string;
};

const RATIONALE_STOP_WORDS = new Set([
  "about", "after", "again", "against", "among", "because", "before", "being",
  "between", "could", "during", "first", "found", "from", "given", "have",
  "however", "including", "into", "journal", "journals", "large", "local",
  "many", "method", "methods", "model", "models", "more", "most", "multi",
  "other", "over", "paper", "present", "proposed", "research", "result",
  "results", "review", "several", "should", "show", "shows", "study", "studies",
  "their", "there", "these", "this", "those", "through", "under", "using",
  "value", "values", "which", "while", "with", "within", "without",
]);

/**
 * Builds a concise, zero-LLM rationale showing which subject/scope terms from
 * the journal metadata overlap with the submitted abstract.
 */
export function buildMatchRationale(
  abstract: string,
  match: Pick<
    JournalFinderMatch,
    | "subjectArea"
    | "doajSubjects"
    | "doajKeywords"
    | "scopusSubjectAreas"
    | "jcrDisciplines"
    | "wosCategories"
    | "scimagoCategories"
    | "scimagoAreas"
    | "about"
  >,
): string | undefined {
  const abstractTokens = new Set(
    (abstract.toLowerCase().match(/[a-z][a-z0-9-]{3,}/g) ?? []).filter(
      (token) => !RATIONALE_STOP_WORDS.has(token),
    ),
  );
  if (abstractTokens.size === 0) return undefined;

  const candidateFields = [
    match.subjectArea,
    match.doajSubjects,
    match.doajKeywords,
    ...match.scopusSubjectAreas,
    ...match.jcrDisciplines,
    ...match.wosCategories,
    ...match.scimagoCategories,
    ...match.scimagoAreas,
  ].filter((value): value is string => Boolean(value && value.trim()));

  const matchedTerms: string[] = [];
  const seen = new Set<string>();
  for (const field of candidateFields) {
    const tokens = field.toLowerCase().match(/[a-z][a-z0-9-]{3,}/g) ?? [];
    for (const token of tokens) {
      if (seen.has(token) || RATIONALE_STOP_WORDS.has(token)) continue;
      if (abstractTokens.has(token)) {
        seen.add(token);
        matchedTerms.push(token);
        if (matchedTerms.length >= 4) break;
      }
    }
    if (matchedTerms.length >= 4) break;
  }

  if (matchedTerms.length > 0) {
    return `Overlapping scope terms: ${matchedTerms.join(", ")}`;
  }

  const fallbackSubject =
    match.jcrDisciplines[0] ??
    match.scopusSubjectAreas[0] ??
    match.scimagoAreas[0] ??
    match.subjectArea;
  if (fallbackSubject) {
    return `Closest scope area: ${fallbackSubject}`;
  }
  return undefined;
}

type RawJournalFinderMatch = JournalFinderMatch & {
  similarity: number | string;
};

export class JournalFinderEmbeddingError extends Error {
  constructor(cause: unknown) {
    super("Journal Finder could not load its embedding model.", { cause });
    this.name = "JournalFinderEmbeddingError";
  }
}

/** Columns the result card renders. Shared by both query shapes below. */
const MATCH_COLUMNS = Prisma.sql`
  journal."id",
  journal."title",
  journal."publisher",
  journal."website",
  journal."about",
  journal."subjectArea",
  journal."openAlexDoajListed",
  journal."doajSubjects",
  journal."doajKeywords",
  journal."doajHasApc",
  journal."doajApcAmount",
  journal."scopusIndexStatus"::text AS "scopusIndexStatus",
  journal."scopusDataVersion",
  journal."scopusSubjectAreas",
  journal."abdcRanking"::text AS "abdcRanking",
  journal."abdcYear",
  journal."jcrImpactFactor",
  journal."jcrYear",
  journal."jcrQuartile"::text AS "jcrQuartile",
  journal."jcrDisciplines",
  journal."wosCategories",
  journal."sjrScore",
  journal."sjrYear",
  journal."sjrQuartile"::text AS "sjrQuartile",
  journal."scimagoCategories",
  journal."scimagoAreas"
`;

/** A journal only ranks if it has at least one scope or subject signal. */
const HAS_SCOPE_SIGNAL = Prisma.sql`(
  NULLIF(BTRIM(journal."about"), '') IS NOT NULL
  OR NULLIF(BTRIM(journal."subjectArea"), '') IS NOT NULL
  OR NULLIF(BTRIM(journal."doajSubjects"), '') IS NOT NULL
  OR NULLIF(BTRIM(journal."doajKeywords"), '') IS NOT NULL
  OR cardinality(journal."scopusSubjectAreas") > 0
  OR cardinality(journal."jcrDisciplines") > 0
  OR cardinality(journal."wosCategories") > 0
  OR cardinality(journal."scimagoCategories") > 0
  OR cardinality(journal."scimagoAreas") > 0
)`;

/**
 * Ranks journals for an abstract, optionally narrowed by the shared filter
 * spec. Filters are applied inside the query (see `buildJournalFilterSql`) so
 * a match is never dropped after the LIMIT.
 */
export async function findJournalsForAbstract(
  abstract: string,
  filters?: unknown,
): Promise<JournalFinderMatch[]> {
  const chunks = splitTextIntoChunks(abstract);
  let vectors: number[][];
  try {
    vectors = await embedTexts(chunks);
  } catch (error) {
    throw new JournalFinderEmbeddingError(error);
  }
  const vector = toVectorLiteral(averageEmbeddingVectors(vectors));
  const filterSql = buildJournalFilterSql(filters);

  // A filtered request must not ride the HNSW index: it applies the WHERE
  // clause after choosing candidates, so a selective filter can starve the
  // LIMIT (this is what made Scopus-filtered matches collapse). Materializing
  // the matching rows forces an exact sort over exactly the filtered set. The
  // endpoint is rate-limited (20/hour), so the cost is bounded and the result
  // is complete.
  const rows =
    filterSql.sql.length > 0
      ? await prisma.$queryRaw<RawJournalFinderMatch[]>`
          WITH matched AS MATERIALIZED (
            SELECT journal."id", journal."embedding"
            FROM "public"."Journal" AS journal
            WHERE journal."isDeleted" = false
              AND journal."embedding" IS NOT NULL
              AND ${HAS_SCOPE_SIGNAL}
              ${filterSql}
          )
          SELECT
            ${MATCH_COLUMNS},
            (
              1 - (
                journal."embedding" <=> CAST(${vector} AS vector)
              )
            )::float8 AS "similarity"
          FROM "public"."Journal" AS journal
          JOIN matched ON matched."id" = journal."id"
          ORDER BY matched."embedding" <=> CAST(${vector} AS vector)
          LIMIT ${JOURNAL_FINDER_RESULT_LIMIT}
        `
      : await prisma.$queryRaw<RawJournalFinderMatch[]>`
          SELECT
            ${MATCH_COLUMNS},
            (
              1 - (
                journal."embedding" <=> CAST(${vector} AS vector)
              )
            )::float8 AS "similarity"
          FROM "public"."Journal" AS journal
          WHERE journal."isDeleted" = false
            AND journal."embedding" IS NOT NULL
            AND ${HAS_SCOPE_SIGNAL}
          ORDER BY journal."embedding" <=> CAST(${vector} AS vector)
          LIMIT ${JOURNAL_FINDER_RESULT_LIMIT}
        `;

  return rows.map((row) => {
    const rawSimilarity = Number(row.similarity);
    const matchReason = buildMatchRationale(abstract, row);
    return {
      ...row,
      similarity: Number.isFinite(rawSimilarity)
        ? Math.max(0, Math.min(1, rawSimilarity))
        : 0,
      ...(matchReason ? { matchReason } : {}),
    };
  });
}
