import { randomBytes } from "node:crypto";

import { Redis } from "@upstash/redis";
import type { Prisma } from "@prisma/client";

import prisma from "@/lib/db";
import { normalizeIssn } from "@/lib/journal-identifiers";
import { journalSourceFieldPatch } from "@/lib/openalex/journal-enrichment";
import {
  findJournalSourceData,
  getJournalSourceIndex,
  type JournalSourceIndex,
} from "@/lib/openalex/journal-source-data";
import { revalidateContent } from "@/lib/tri-split/modules/registry";
import { validateExternalUrl } from "@/lib/external-url";

export { normalizeIssn } from "@/lib/journal-identifiers";

const CURSOR_KEY = "openalex:journals:cursor";
const DONE_AT_KEY = "openalex:journals:done-at";
const LOCK_KEY = "openalex:journals:lock";
const LOCK_TTL_MS = 5 * 60 * 1_000;
const RESCAN_INTERVAL_MS = 24 * 60 * 60 * 1_000;
const SOURCE_BACKFILL_LIMIT = 100;
const OPENALEX_REQUEST_TIMEOUT_MS = 30_000;
const DEFAULT_LIMIT = 25;
const MAX_LIMIT = 100;
const SOURCE_DATA_SELECT = {
  openAlexDoajListed: true,
  printIssn: true,
  electronicIssn: true,
  jcrImpactFactor: true,
  jcrYear: true,
  jcrQuartile: true,
  jcrDisciplines: true,
  jcrCategoryQuartiles: true,
  jcrTotalCitations: true,
  jcrSourceUrl: true,
  aboutSourceUrl: true,
  subjectArea: true,
  doajDataVersion: true,
  doajJournalUrl: true,
  doajSubjects: true,
  doajKeywords: true,
  doajAcceptedLanguages: true,
  doajLicense: true,
  doajLicenseTermsUrl: true,
  doajReviewProcess: true,
  doajReviewProcessUrl: true,
  doajHasPlagiarismScreening: true,
  doajEditorialBoardUrl: true,
  doajAuthorInstructionsUrl: true,
  doajAverageWeeksToPublication: true,
  doajHasApc: true,
  doajApcAmount: true,
  doajApcInformationUrl: true,
  doajHasWaiverPolicy: true,
  doajWaiverPolicyUrl: true,
  doajHasOtherFees: true,
  doajOtherFeesInformationUrl: true,
  doajPreservationServices: true,
  scopusIndexStatus: true,
  scopusCheckedAt: true,
  scopusSourceUrl: true,
  scopusDataVersion: true,
  scopusCoverage: true,
  scopusDiscontinuedTitles: true,
  scopusLanguages: true,
  scopusOpenAccessStatus: true,
  scopusSubjectCodes: true,
  scopusSubjectAreas: true,
  abdcIndexStatus: true,
  abdcCheckedAt: true,
  abdcSourceUrl: true,
  abdcYear: true,
  abdcJournalStartYear: true,
  abdcFieldOfResearch: true,
  sjrScore: true,
  sjrQuartile: true,
  sjrYear: true,
  sjrSourceUrl: true,
  scimagoHIndex: true,
  scimagoOpenAccess: true,
  scimagoOpenAccessDiamond: true,
  scimagoCategories: true,
  scimagoAreas: true,
  wosIndexStatus: true,
  wosDataVersion: true,
  wosCategories: true,
  wosIndexes: true,
} as const;

type OpenAlexTopic = {
  display_name?: string;
  field?: { display_name?: string } | null;
  subfield?: { display_name?: string } | null;
  domain?: { display_name?: string } | null;
};

type OpenAlexSource = {
  id: string;
  display_name?: string | null;
  issn_l?: string | null;
  issn?: string[] | null;
  homepage_url?: string | null;
  host_organization_name?: string | null;
  works_count?: number | null;
  cited_by_count?: number | null;
  is_in_doaj?: boolean | null;
  is_core?: boolean | null;
  first_publication_year?: number | null;
  last_publication_year?: number | null;
  updated_date?: string | null;
  summary_stats?: {
    h_index?: number | null;
    "2yr_mean_citedness"?: number | null;
  } | null;
  topics?: OpenAlexTopic[] | null;
  listed_in?: string[] | null;
  type?: string | null;
};

type OpenAlexPage = {
  results?: OpenAlexSource[];
  meta?: { next_cursor?: string | null };
};

export type JournalImportResult = {
  success: true;
  fetched: number;
  imported: number;
  updated: number;
  skipped: number;
  sourceEnriched: number;
  nextCursor: string | null;
  complete: boolean;
};

type RedisLike = Pick<Redis, "get" | "set" | "del">;

export function clampImportLimit(value: number | undefined): number {
  if (!value || !Number.isFinite(value)) return DEFAULT_LIMIT;
  return Math.min(MAX_LIMIT, Math.max(1, Math.floor(value)));
}

export function acceptedSource(source: OpenAlexSource): boolean {
  return Boolean(
    source.type === "journal" &&
      normalizeIssn(source.issn_l) &&
      source.display_name?.trim(),
  );
}

function safeDate(value: string | null | undefined): Date | undefined {
  if (!value) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

function safeHomepageUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    return validateExternalUrl(value, "OpenAlex homepage");
  } catch {
    return null;
  }
}

function jsonValue(value: unknown): Prisma.InputJsonValue | undefined {
  return value === undefined ? undefined : (value as Prisma.InputJsonValue);
}

function openAlexFields(source: OpenAlexSource) {
  const issn = normalizeIssn(source.issn_l);
  if (!issn || !source.display_name?.trim()) {
    throw new Error("OpenAlex source failed normalization");
  }

  const homepage = safeHomepageUrl(source.homepage_url);
  return {
    title: source.display_name.trim().slice(0, 128),
    issn,
    publisher: source.host_organization_name?.trim().slice(0, 64) || null,
    website: homepage,
    subjectArea:
      source.topics?.[0]?.field?.display_name?.trim().slice(0, 64) || null,
    dataSource: "OPENALEX" as const,
    openAlexId: source.id,
    openAlexUpdatedAt: safeDate(source.updated_date),
    openAlexFirstPublicationYear: source.first_publication_year ?? null,
    openAlexLastPublicationYear: source.last_publication_year ?? null,
    openAlexWorksCount: source.works_count ?? null,
    openAlexCitedByCount: source.cited_by_count ?? null,
    openAlexHIndex: source.summary_stats?.h_index ?? null,
    openAlexTwoYearMeanCitedness:
      source.summary_stats?.["2yr_mean_citedness"] ?? null,
    openAlexIsCore: source.is_core ?? null,
    openAlexDoajListed: source.is_in_doaj ?? null,
    openAlexTopics: jsonValue(source.topics),
    openAlexListedIn: jsonValue(source.listed_in),
  };
}

export function openAlexRefreshData(source: OpenAlexSource) {
  const fields = openAlexFields(source);
  return {
    title: fields.title,
    issn: fields.issn,
    publisher: fields.publisher,
    website: fields.website,
    subjectArea: fields.subjectArea,
    dataSource: fields.dataSource,
    openAlexId: fields.openAlexId,
    openAlexUpdatedAt: fields.openAlexUpdatedAt,
    openAlexFirstPublicationYear: fields.openAlexFirstPublicationYear,
    openAlexLastPublicationYear: fields.openAlexLastPublicationYear,
    openAlexWorksCount: fields.openAlexWorksCount,
    openAlexCitedByCount: fields.openAlexCitedByCount,
    openAlexHIndex: fields.openAlexHIndex,
    openAlexTwoYearMeanCitedness: fields.openAlexTwoYearMeanCitedness,
    openAlexIsCore: fields.openAlexIsCore,
    openAlexDoajListed: fields.openAlexDoajListed,
    openAlexTopics: fields.openAlexTopics,
    openAlexListedIn: fields.openAlexListedIn,
  };
}

function journalData(
  source: OpenAlexSource,
  authorId: string,
  sourceIndex: JournalSourceIndex,
) {
  const fields = openAlexFields(source);
  const sourceData = findJournalSourceData(sourceIndex, [
    source.issn_l,
    ...(source.issn ?? []),
  ]);
  const sourcePatch = journalSourceFieldPatch(sourceData, {
    openAlexDoajListed: fields.openAlexDoajListed,
    jcrImpactFactor: null,
    jcrQuartile: "NONE",
    jcrDisciplines: [],
    jcrCategoryQuartiles: [],
    aboutSourceUrl: null,
    subjectArea: fields.subjectArea,
    scopusIndexStatus: "UNKNOWN",
    abdcIndexStatus: "UNKNOWN",
    sjrScore: null,
    sjrQuartile: "NONE",
    sjrSourceUrl: null,
  });

  return {
    ...fields,
    ...sourcePatch,
    sourceDataCheckedAt: new Date(),
    authorId,
    isFrozen: false,
    isAnonymous: false,
  };
}

async function enrichExistingJournals(sourceIndex: JournalSourceIndex): Promise<{
  count: number;
  authorIds: string[];
}> {
  const baseWhere = {
    dataSource: "OPENALEX" as const,
    isDeleted: false,
  };
  const repairCandidates = await prisma.journal.findMany({
    where: {
      ...baseWhere,
      sjrScore: { gt: 100 },
      sjrSourceUrl: { startsWith: "https://www.scimagojr.com/" },
    },
    select: {
      id: true,
      issn: true,
      authorId: true,
      ...SOURCE_DATA_SELECT,
    },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    take: SOURCE_BACKFILL_LIMIT,
  });
  const pendingLimit = SOURCE_BACKFILL_LIMIT - repairCandidates.length;
  const pendingJournals =
    pendingLimit > 0
      ? await prisma.journal.findMany({
          where: {
            ...baseWhere,
            sourceDataCheckedAt: null,
            ...(repairCandidates.length > 0
              ? { id: { notIn: repairCandidates.map((journal) => journal.id) } }
              : {}),
          },
          select: {
            id: true,
            issn: true,
            authorId: true,
            ...SOURCE_DATA_SELECT,
          },
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
          take: pendingLimit,
        })
      : [];
  const journals = [...repairCandidates, ...pendingJournals];

  const checkedAt = new Date();
  const authorIds = new Set<string>();
  let count = 0;
  const updates = journals.map((journal) => {
    const sourceData = findJournalSourceData(sourceIndex, [journal.issn]);
    const sourcePatch = journalSourceFieldPatch(
      sourceData,
      journal,
      checkedAt,
    );
    if (Object.keys(sourcePatch).length > 0) {
      count += 1;
      authorIds.add(journal.authorId);
    }
    return prisma.journal.update({
      where: { id: journal.id },
      data: {
        ...sourcePatch,
        sourceDataCheckedAt: checkedAt,
      },
    });
  });
  if (updates.length > 0) await prisma.$transaction(updates);

  return {
    count,
    authorIds: [...authorIds],
  };
}

async function releaseLock(
  redis: RedisLike,
  token: string,
): Promise<void> {
  try {
    if ((await redis.get(LOCK_KEY)) === token) await redis.del(LOCK_KEY);
  } catch (error) {
    console.warn("[openalex-import] failed to release lock", error);
  }
}

async function fetchPage(cursor: string, limit: number): Promise<OpenAlexPage> {
  const url = new URL("https://api.openalex.org/sources");
  url.searchParams.set("filter", "type:journal,has_issn:true");
  url.searchParams.set("per-page", String(limit));
  url.searchParams.set("cursor", cursor);
  url.searchParams.set(
    "select",
    [
      "id",
      "display_name",
      "issn_l",
      "issn",
      "homepage_url",
      "host_organization_name",
      "works_count",
      "cited_by_count",
      "is_in_doaj",
      "is_core",
      "first_publication_year",
      "last_publication_year",
      "updated_date",
      "summary_stats",
      "topics",
      "listed_in",
      "type",
    ].join(","),
  );

  const headers = new Headers();
  if (process.env.OPENALEX_API_KEY) {
    headers.set("Authorization", `Bearer ${process.env.OPENALEX_API_KEY}`);
  }

  const response = await fetch(url, {
    headers,
    signal: AbortSignal.timeout(OPENALEX_REQUEST_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error(`OpenAlex returned HTTP ${response.status}`);
  }
  return (await response.json()) as OpenAlexPage;
}

export async function runOpenAlexJournalImport(options?: {
  limit?: number;
  redis?: RedisLike;
  sourceIndex?: JournalSourceIndex;
}): Promise<JournalImportResult | { success: false; reason: "locked" | "redis_unavailable" }> {
  let redis: RedisLike;
  try {
    redis = options?.redis ?? Redis.fromEnv();
  } catch {
    return { success: false, reason: "redis_unavailable" };
  }

  const token = randomBytes(16).toString("hex");
  let acquired: string | null;
  try {
    acquired = await redis.set(LOCK_KEY, token, {
      nx: true,
      px: LOCK_TTL_MS,
    });
  } catch {
    return { success: false, reason: "redis_unavailable" };
  }

  if (acquired !== "OK") return { success: false, reason: "locked" };

  const startedAt = performance.now();
  let stage = "reading cursor";
  try {
    const limit = clampImportLimit(options?.limit);
    let cursor = (await redis.get<string>(CURSOR_KEY)) ?? "*";
    if (cursor === "done") {
      const doneAt = Number(await redis.get<string>(DONE_AT_KEY));
      if (Number.isFinite(doneAt) && Date.now() - doneAt < RESCAN_INTERVAL_MS) {
        return {
          success: true,
          fetched: 0,
          imported: 0,
          updated: 0,
          skipped: 0,
          sourceEnriched: 0,
          nextCursor: null,
          complete: true,
        };
      }
      await redis.set(CURSOR_KEY, "*");
      cursor = "*";
    }
    stage = "fetching OpenAlex page";
    const page = await fetchPage(cursor, limit);
    const sources = page.results ?? [];
    stage = "loading local journal datasets";
    const sourceIndex =
      options?.sourceIndex ?? (await getJournalSourceIndex());
    stage = "resolving catalog account";
    let authorId = process.env.OPENALEX_IMPORT_AUTHOR_ID;
    if (!authorId && process.env.OPENALEX_IMPORT_AUTHOR_EMAIL) {
      const author = await prisma.user.findUnique({
        where: { email: process.env.OPENALEX_IMPORT_AUTHOR_EMAIL },
        select: { id: true },
      });
      authorId = author?.id;
    }
    if (!authorId) throw new Error("OPENALEX_IMPORT_AUTHOR_ID is not configured");

    stage = "backfilling existing journals";
    const sourceBackfill = await enrichExistingJournals(sourceIndex);
    let imported = 0;
    let updated = 0;
    let skipped = 0;

    stage = "importing OpenAlex page";
    for (const source of sources) {
      if (!acceptedSource(source)) {
        skipped += 1;
        continue;
      }

      const refreshData = openAlexRefreshData(source);
      const sourceData = findJournalSourceData(sourceIndex, [
        source.issn_l,
        ...(source.issn ?? []),
      ]);
      const existing = await prisma.journal.findUnique({
        where: { openAlexId: source.id },
        select: {
          id: true,
          ...SOURCE_DATA_SELECT,
        },
      });

      if (existing) {
        await prisma.journal.update({
          where: { openAlexId: source.id },
          data: {
            ...refreshData,
            ...journalSourceFieldPatch(sourceData, existing),
            sourceDataCheckedAt: new Date(),
          },
        });
        updated += 1;
        continue;
      }

      const sameIssn = await prisma.journal.findFirst({
        where: {
          issn: refreshData.issn,
          OR: [{ openAlexId: null }, { openAlexId: { not: source.id } }],
        },
        select: { id: true },
      });
      if (sameIssn) {
        skipped += 1;
        continue;
      }

      const data = journalData(source, authorId, sourceIndex);
      await prisma.$transaction(async (tx) => {
        await tx.journal.create({ data });

        await tx.user.update({
          where: { id: authorId },
          data: { journalCount: { increment: 1 } },
        });
      });

      imported += 1;
    }

    stage = "saving OpenAlex cursor";
    const nextCursor = page.meta?.next_cursor ?? null;
    if (nextCursor) {
      await redis.set(CURSOR_KEY, nextCursor);
      await redis.del(DONE_AT_KEY);
    } else {
      await redis.set(CURSOR_KEY, "done");
      await redis.set(DONE_AT_KEY, String(Date.now()));
    }
    if (sources.length > 0 || sourceBackfill.count > 0) {
      revalidateContent(
        "JOURNAL",
        authorId,
        ...sourceBackfill.authorIds,
      );
    }

    console.info("[openalex-import] completed", {
      durationMs: Math.round(performance.now() - startedAt),
      fetched: sources.length,
      imported,
      updated,
      skipped,
      sourceEnriched: sourceBackfill.count,
    });
    return {
      success: true,
      fetched: sources.length,
      imported,
      updated,
      skipped,
      sourceEnriched: sourceBackfill.count,
      nextCursor,
      complete: !nextCursor,
    };
  } catch (error) {
    console.error("[openalex-import] failed", {
      stage,
      durationMs: Math.round(performance.now() - startedAt),
      error,
    });
    throw error;
  } finally {
    await releaseLock(redis, token);
  }
}
