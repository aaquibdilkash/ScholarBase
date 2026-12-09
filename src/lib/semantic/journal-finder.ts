import prisma from "@/lib/db";
import { JOURNAL_FINDER_RESULT_LIMIT } from "@/constants/journal-finder";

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
};

type RawJournalFinderMatch = JournalFinderMatch & {
  similarity: number | string;
};

export class JournalFinderEmbeddingError extends Error {
  constructor(cause: unknown) {
    super("Journal Finder could not load its embedding model.", { cause });
    this.name = "JournalFinderEmbeddingError";
  }
}

export async function findJournalsForAbstract(
  abstract: string,
): Promise<JournalFinderMatch[]> {
  const chunks = splitTextIntoChunks(abstract);
  let vectors: number[][];
  try {
    vectors = await embedTexts(chunks);
  } catch (error) {
    throw new JournalFinderEmbeddingError(error);
  }
  const vector = toVectorLiteral(averageEmbeddingVectors(vectors));

  const rows = await prisma.$queryRaw<RawJournalFinderMatch[]>`
    SELECT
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
      journal."scimagoAreas",
      (
        1 - (
          journal."embedding" <=> CAST(${vector} AS vector)
        )
      )::float8 AS "similarity"
    FROM "public"."Journal" AS journal
    WHERE journal."isDeleted" = false
      AND journal."embedding" IS NOT NULL
      AND (
        NULLIF(BTRIM(journal."about"), '') IS NOT NULL
        OR NULLIF(BTRIM(journal."subjectArea"), '') IS NOT NULL
        OR NULLIF(BTRIM(journal."doajSubjects"), '') IS NOT NULL
        OR NULLIF(BTRIM(journal."doajKeywords"), '') IS NOT NULL
        OR cardinality(journal."scopusSubjectAreas") > 0
        OR cardinality(journal."jcrDisciplines") > 0
        OR cardinality(journal."wosCategories") > 0
        OR cardinality(journal."scimagoCategories") > 0
        OR cardinality(journal."scimagoAreas") > 0
      )
    ORDER BY journal."embedding" <=> CAST(${vector} AS vector)
    LIMIT ${JOURNAL_FINDER_RESULT_LIMIT}
  `;

  return rows.map((row) => {
    const { similarity: _similarity, ...journal } = row;
    return journal;
  });
}
