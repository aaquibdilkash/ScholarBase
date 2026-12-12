import type { Prisma } from "@prisma/client";
import prisma from "@/lib/db";
import { JOURNAL_FILTER_SPEC } from "@/lib/list-filters/journal";
import type { FilterValues } from "@/lib/list-filters/types";
import { andWhereClauses, buildFilterWhere } from "@/lib/list-filters/where";

export const ANALYZED_PAPER_CARD_SELECT = {
  id: true,
  slug: true,
  title: true,
  authorsJson: true,
  publicationYear: true,
  journalName: true,
  journalId: true,
  doi: true,
  oaPdfUrl: true,
  citationCount: true,
  enrichedAt: true,
  abdcSnapshot: true,
  scopusSnapshot: true,
  wosSnapshot: true,
  jcrIfSnapshot: true,
  structuredSummary: true,
  journal: {
    select: {
      id: true,
      title: true,
      issn: true,
      publisher: true,
      abdcRanking: true,
      scopusQuartile: true,
      scopusIndexStatus: true,
      sjrQuartile: true,
      wosIndex: true,
      jcrImpactFactor: true,
      jcrQuartile: true,
      openAccess: true,
      openAlexDoajListed: true,
    },
  },
} as const satisfies Prisma.LiteratureWorkSelect;

export type AnalyzedPaperCard = Prisma.LiteratureWorkGetPayload<{
  select: typeof ANALYZED_PAPER_CARD_SELECT;
}>;

export function buildIndexablePapersWhere({
  query,
  filters,
  journalId,
}: {
  query?: string;
  filters?: FilterValues;
  journalId?: string;
}): Prisma.LiteratureWorkWhereInput {
  const cleanQuery = query?.trim().slice(0, 120) ?? "";
  const journalSpecWhere = filters
    ? buildFilterWhere(JOURNAL_FILTER_SPEC, filters)
    : {};

  return andWhereClauses(
    { isIndexable: true, slug: { not: null } },
    journalId ? { journalId } : {},
    Object.keys(journalSpecWhere).length > 0 ? { journal: journalSpecWhere } : {},
    cleanQuery
      ? {
          OR: [
            { title: { contains: cleanQuery, mode: "insensitive" } },
            { journalName: { contains: cleanQuery, mode: "insensitive" } },
            { abstract: { contains: cleanQuery, mode: "insensitive" } },
          ],
        }
      : {},
  ) as Prisma.LiteratureWorkWhereInput;
}

export async function listIndexablePapers({
  query,
  filters,
  sort = "recent",
  page = 1,
  pageSize = 20,
}: {
  query?: string;
  filters?: FilterValues;
  sort?: "recent" | "cited";
  page?: number;
  pageSize?: number;
}) {
  const safePage = Math.max(1, Math.floor(page));
  const safePageSize = Math.min(40, Math.max(1, Math.floor(pageSize)));
  const where = buildIndexablePapersWhere({ query, filters });

  const orderBy: Prisma.LiteratureWorkOrderByWithRelationInput[] =
    sort === "cited"
      ? [{ citationCount: "desc" }, { enrichedAt: "desc" }]
      : [{ enrichedAt: "desc" }, { citationCount: "desc" }];

  const [papers, totalCount] = await Promise.all([
    prisma.literatureWork.findMany({
      where,
      select: ANALYZED_PAPER_CARD_SELECT,
      orderBy,
      skip: (safePage - 1) * safePageSize,
      take: safePageSize,
    }),
    prisma.literatureWork.count({ where }),
  ]);

  const totalPages = Math.max(1, Math.ceil(totalCount / safePageSize));

  return {
    papers,
    totalCount,
    page: Math.min(safePage, totalPages),
    totalPages,
    pageSize: safePageSize,
  };
}

export async function getTopAnalyzedPapersForJournal(
  journalId: string,
  take = 8,
): Promise<AnalyzedPaperCard[]> {
  if (!journalId) return [];
  return prisma.literatureWork.findMany({
    where: {
      isIndexable: true,
      slug: { not: null },
      journalId,
    },
    select: ANALYZED_PAPER_CARD_SELECT,
    orderBy: [{ citationCount: "desc" }, { enrichedAt: "desc" }],
    take,
  });
}

export async function getRelatedAnalyzedPapers({
  workId,
  journalId,
  publicationYear,
  take = 6,
}: {
  workId: string;
  journalId?: string | null;
  publicationYear?: number | null;
  take?: number;
}): Promise<AnalyzedPaperCard[]> {
  const rows = await prisma.literatureWork.findMany({
    where: {
      id: { not: workId },
      isIndexable: true,
      slug: { not: null },
      ...(journalId || publicationYear
        ? {
            OR: [
              ...(journalId ? [{ journalId }] : []),
              ...(publicationYear
                ? [{ publicationYear: { gte: publicationYear - 2 } }]
                : []),
            ],
          }
        : {}),
    },
    select: ANALYZED_PAPER_CARD_SELECT,
    orderBy: [{ citationCount: "desc" }, { enrichedAt: "desc" }],
    take: take * 2,
  });

  // Prefer same-journal papers first for topical clustering, then highest impact.
  const sameJournal = rows.filter((r) => journalId && r.journalId === journalId);
  const others = rows.filter((r) => !journalId || r.journalId !== journalId);
  return [...sameJournal, ...others].slice(0, take);
}
