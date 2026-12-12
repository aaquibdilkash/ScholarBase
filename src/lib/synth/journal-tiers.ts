import type { Prisma } from "@prisma/client";
import prisma from "@/lib/db";
import { normalizeIssn } from "@/lib/journal-identifiers";
import { JOURNAL_FILTER_SPEC } from "@/lib/list-filters/journal";
import { andWhereClauses, buildFilterWhere } from "@/lib/list-filters/where";
import { matchesJournalFilterSpec } from "./filters";
import type { JournalTierBadge, SynthSearchFilters } from "./types";

const MEMORY_CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour
const MEMORY_CACHE_MAX_ENTRIES = 4000;

export interface JournalTierLookup {
  byOpenAlexId: Record<string, JournalTierBadge>;
  byIssn: Record<string, JournalTierBadge>;
}

type CacheEntry = { badge: JournalTierBadge | null; expiresAt: number };
const memoryCache = new Map<string, CacheEntry>();

function getCached(key: string): JournalTierBadge | null | undefined {
  const entry = memoryCache.get(key);
  if (!entry) return undefined;
  if (entry.expiresAt < Date.now()) {
    memoryCache.delete(key);
    return undefined;
  }
  return entry.badge;
}

function setCached(key: string, badge: JournalTierBadge | null): void {
  if (memoryCache.size >= MEMORY_CACHE_MAX_ENTRIES) {
    const firstKey = memoryCache.keys().next().value;
    if (firstKey) memoryCache.delete(firstKey);
  }
  memoryCache.set(key, { badge, expiresAt: Date.now() + MEMORY_CACHE_TTL_MS });
}

export function normalizeOpenAlexSourceId(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const match = trimmed.match(/(?:openalex\.org\/)?(S\d+)$/i);
  return match ? match[1].toUpperCase() : trimmed.toUpperCase();
}

function formatHyphenatedIssn(norm8: string): string {
  return `${norm8.slice(0, 4)}-${norm8.slice(4)}`;
}

/**
 * Targeted batch lookup against Postgres indexes (`openAlexId`, `issn`,
 * `printIssn`, `electronicIssn`) plus an in-process bounded TTL cache.
 */
export async function matchJournalTiersForBatch(params: {
  openAlexSourceIds?: Array<string | null | undefined>;
  issns?: Array<string | null | undefined>;
}): Promise<JournalTierLookup> {
  const byOpenAlexId: Record<string, JournalTierBadge> = {};
  const byIssn: Record<string, JournalTierBadge> = {};

  const missingOaIds = new Set<string>();
  const missingIssnNorms = new Set<string>();

  for (const raw of params.openAlexSourceIds ?? []) {
    const norm = normalizeOpenAlexSourceId(raw);
    if (!norm) continue;
    const cached = getCached(`oa:${norm}`);
    if (cached !== undefined) {
      if (cached) byOpenAlexId[norm] = cached;
    } else {
      missingOaIds.add(norm);
    }
  }

  for (const raw of params.issns ?? []) {
    const norm = normalizeIssn(raw);
    if (!norm) continue;
    const cached = getCached(`issn:${norm}`);
    if (cached !== undefined) {
      if (cached) byIssn[norm] = cached;
    } else {
      missingIssnNorms.add(norm);
    }
  }

  if (missingOaIds.size === 0 && missingIssnNorms.size === 0) {
    return { byOpenAlexId, byIssn };
  }

  const orClauses: Prisma.JournalWhereInput[] = [];
  if (missingOaIds.size > 0) {
    const oaVariants = Array.from(missingOaIds).flatMap((id) => [
      id,
      `https://openalex.org/${id}`,
    ]);
    orClauses.push({ openAlexId: { in: oaVariants } });
  }
  if (missingIssnNorms.size > 0) {
    const issnVariants = Array.from(missingIssnNorms).flatMap((n) => [
      n,
      formatHyphenatedIssn(n),
    ]);
    orClauses.push(
      { issn: { in: issnVariants } },
      { printIssn: { in: issnVariants } },
      { electronicIssn: { in: issnVariants } },
    );
  }

  const rows = await prisma.journal.findMany({
    where: {
      isDeleted: false,
      OR: orClauses,
    },
    select: {
      id: true,
      title: true,
      openAlexId: true,
      issn: true,
      printIssn: true,
      electronicIssn: true,
      abdcRanking: true,
      scopusQuartile: true,
      scopusIndexStatus: true,
      sjrQuartile: true,
      wosIndex: true,
      wosQuartile: true,
      jcrImpactFactor: true,
      jcrQuartile: true,
      openAccess: true,
      openAlexDoajListed: true,
    },
  });

  for (const row of rows) {
    const sourceId = normalizeOpenAlexSourceId(row.openAlexId);
    const badge: JournalTierBadge = {
      journalId: row.id,
      journalTitle: row.title,
      abdcRanking: row.abdcRanking,
      scopusQuartile: row.scopusQuartile,
      scopusIndexStatus: row.scopusIndexStatus,
      sjrQuartile: row.sjrQuartile,
      wosIndex: row.wosIndex,
      wosQuartile: row.wosQuartile,
      jcrImpactFactor: row.jcrImpactFactor,
      jcrQuartile: row.jcrQuartile,
      openAccess: row.openAccess,
      openAlexDoajListed: row.openAlexDoajListed,
      openAlexSourceId: sourceId,
    };

    if (sourceId) {
      byOpenAlexId[sourceId] = badge;
      setCached(`oa:${sourceId}`, badge);
      missingOaIds.delete(sourceId);
    }
    for (const rawIssn of [row.issn, row.printIssn, row.electronicIssn]) {
      const norm = normalizeIssn(rawIssn);
      if (norm) {
        if (!byIssn[norm]) byIssn[norm] = badge;
        setCached(`issn:${norm}`, badge);
        missingIssnNorms.delete(norm);
      }
    }
  }

  for (const oaId of missingOaIds) setCached(`oa:${oaId}`, null);
  for (const issn of missingIssnNorms) setCached(`issn:${issn}`, null);

  return { byOpenAlexId, byIssn };
}

export function resolveJournalTierBadge(
  lookup: JournalTierLookup,
  params: { openAlexSourceId?: string | null; issns?: Array<string | null | undefined> },
): JournalTierBadge | null {
  const normSource = normalizeOpenAlexSourceId(params.openAlexSourceId);
  if (normSource && lookup.byOpenAlexId[normSource]) {
    return lookup.byOpenAlexId[normSource];
  }
  for (const raw of params.issns ?? []) {
    const norm = normalizeIssn(raw);
    if (norm && lookup.byIssn[norm]) {
      return lookup.byIssn[norm];
    }
  }
  return null;
}

/**
 * Evaluates a `JournalTierBadge` against the exact `JOURNAL_FILTER_SPEC`
 * shared with `/journal-finder`. Any field/option added to `JOURNAL_FILTER_SPEC`
 * works here automatically with zero duplicated conditionals.
 */
export function matchesJournalTierFilters(
  badge: JournalTierBadge | null,
  filters: Pick<SynthSearchFilters, "journalFilters" | "journalIds">,
): boolean {
  if (filters.journalIds?.length) {
    if (!badge || !filters.journalIds.includes(badge.journalId)) {
      return false;
    }
  }
  return filters.journalFilters
    ? matchesJournalFilterSpec(badge, filters.journalFilters)
    : true;
}

export async function getNarrowOpenAlexSourceIds(
  filters: Pick<SynthSearchFilters, "journalFilters" | "journalIds">,
): Promise<string[] | null> {
  const specWhere = filters.journalFilters
    ? buildFilterWhere(JOURNAL_FILTER_SPEC, filters.journalFilters)
    : {};
  const hasFilters =
    Object.keys(specWhere).length > 0 || Boolean(filters.journalIds?.length);

  if (!hasFilters) return null;

  const where = andWhereClauses(
    { isDeleted: false, openAlexId: { not: null } },
    filters.journalIds?.length ? { id: { in: filters.journalIds } } : {},
    specWhere,
  ) as Prisma.JournalWhereInput;

  const matched = await prisma.journal.findMany({
    where,
    select: { openAlexId: true },
    take: 51,
  });

  if (matched.length === 0 || matched.length > 50) {
    return null;
  }

  const ids = matched
    .map((m) => normalizeOpenAlexSourceId(m.openAlexId))
    .filter((id): id is string => Boolean(id));

  return ids.length > 0 ? ids : null;
}
