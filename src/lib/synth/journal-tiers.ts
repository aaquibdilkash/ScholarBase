import type { Prisma } from "@prisma/client";
import prisma from "@/lib/db";
import { normalizeIssn } from "@/lib/journal-identifiers";
import { JOURNAL_FILTER_SPEC } from "@/lib/list-filters/journal";
import { andWhereClauses, buildFilterWhere } from "@/lib/list-filters/where";
import { matchesJournalFilterSpec } from "./filters";
import type { JournalTierBadge, SynthSearchFilters } from "./types";

const MEMORY_CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour for hits
const MEMORY_CACHE_MISS_TTL_MS = 2 * 60 * 1000; // 2 min for misses so newly seeded journals appear quickly
const MEMORY_CACHE_MAX_ENTRIES = 4000;

export interface JournalTierLookup {
  byOpenAlexId: Record<string, JournalTierBadge>;
  byIssn: Record<string, JournalTierBadge>;
  byTitle?: Record<string, JournalTierBadge>;
}

/**
 * Canonical title key for matching journals when ISSNs are missing or differ
 * (e.g. "The British Accounting Review" -> "british accounting review",
 * "Journal of Sustainable Finance & Investment" -> "journal of sustainable finance and investment").
 */
export function normalizeJournalTitleKey(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const cleaned = raw
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/&/g, " and ")
    .replace(/^the\s+/i, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  return cleaned.length >= 3 ? cleaned : null;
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
  const ttl = badge === null ? MEMORY_CACHE_MISS_TTL_MS : MEMORY_CACHE_TTL_MS;
  memoryCache.set(key, { badge, expiresAt: Date.now() + ttl });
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
 * `printIssn`, `electronicIssn`, plus normalized `title` fallback when ISSNs
 * are absent) backed by an in-process bounded TTL cache.
 */
export async function matchJournalTiersForBatch(params: {
  openAlexSourceIds?: Array<string | null | undefined>;
  issns?: Array<string | null | undefined>;
  titles?: Array<string | null | undefined>;
}): Promise<JournalTierLookup> {
  const byOpenAlexId: Record<string, JournalTierBadge> = {};
  const byIssn: Record<string, JournalTierBadge> = {};
  const byTitle: Record<string, JournalTierBadge> = {};

  const missingOaIds = new Set<string>();
  const missingIssnNorms = new Set<string>();
  const missingTitleKeys = new Map<string, string>(); // normKey -> raw trimmed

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

  for (const raw of params.titles ?? []) {
    const norm = normalizeJournalTitleKey(raw);
    if (!norm || !raw) continue;
    const cached = getCached(`title:${norm}`);
    if (cached !== undefined) {
      if (cached) byTitle[norm] = cached;
    } else if (!missingTitleKeys.has(norm)) {
      missingTitleKeys.set(norm, raw.trim());
    }
  }

  if (missingOaIds.size === 0 && missingIssnNorms.size === 0 && missingTitleKeys.size === 0) {
    return { byOpenAlexId, byIssn, byTitle };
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
  if (missingTitleKeys.size > 0) {
    const titleVariants = new Set<string>();
    for (const rawTitle of Array.from(missingTitleKeys.values()).slice(0, 120)) {
      const clean = rawTitle.replace(/\s+/g, " ").trim();
      titleVariants.add(clean);
      if (/^the\s+/i.test(clean)) {
        titleVariants.add(clean.replace(/^the\s+/i, "").trim());
      } else {
        titleVariants.add(`The ${clean}`);
      }
      if (clean.includes("&")) {
        titleVariants.add(clean.replace(/\s*&\s*/g, " and "));
      } else if (/\band\b/i.test(clean)) {
        titleVariants.add(clean.replace(/\s+and\s+/gi, " & "));
      }
    }
    for (const variant of titleVariants) {
      orClauses.push({ title: { equals: variant, mode: "insensitive" } });
    }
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
    const titleKey = normalizeJournalTitleKey(row.title);
    if (titleKey) {
      if (!byTitle[titleKey]) byTitle[titleKey] = badge;
      setCached(`title:${titleKey}`, badge);
      missingTitleKeys.delete(titleKey);
    }
  }

  for (const oaId of missingOaIds) setCached(`oa:${oaId}`, null);
  for (const issn of missingIssnNorms) setCached(`issn:${issn}`, null);
  for (const titleKey of missingTitleKeys.keys()) setCached(`title:${titleKey}`, null);

  return { byOpenAlexId, byIssn, byTitle };
}

export function resolveJournalTierBadge(
  lookup: JournalTierLookup,
  params: {
    openAlexSourceId?: string | null;
    issns?: Array<string | null | undefined>;
    journalTitle?: string | null;
  },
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
  if (lookup.byTitle && params.journalTitle) {
    const titleKey = normalizeJournalTitleKey(params.journalTitle);
    if (titleKey && lookup.byTitle[titleKey]) {
      return lookup.byTitle[titleKey];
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
