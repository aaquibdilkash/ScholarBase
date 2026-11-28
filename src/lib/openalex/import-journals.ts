import { randomBytes } from "node:crypto";

import { Redis } from "@upstash/redis";
import type { Prisma } from "@prisma/client";

import prisma from "@/lib/db";
import { stripHtmlTags } from "@/lib/html";
import { revalidateContent } from "@/lib/tri-split/modules/registry";
import { validateExternalUrl } from "@/lib/external-url";

const CURSOR_KEY = "openalex:journals:cursor";
const DONE_AT_KEY = "openalex:journals:done-at";
const LOCK_KEY = "openalex:journals:lock";
const LOCK_TTL_MS = 5 * 60 * 1_000;
const RESCAN_INTERVAL_MS = 24 * 60 * 60 * 1_000;
const DEFAULT_LIMIT = 25;
const MAX_LIMIT = 100;
const MIN_WORKS = 50;
const ABOUT_MAX_LENGTH = 2_048;
const ENRICHMENT_TIMEOUT_MS = 8_000;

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
  homepage_url?: string | null;
  host_organization_name?: string | null;
  works_count?: number | null;
  cited_by_count?: number | null;
  is_oa?: boolean | null;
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
  nextCursor: string | null;
  complete: boolean;
};

type RedisLike = Pick<Redis, "get" | "set" | "del">;

type IndexStatus = "UNKNOWN" | "VERIFIED" | "NOT_FOUND" | "UNAVAILABLE" | "STALE";

export function clampImportLimit(value: number | undefined): number {
  if (!value || !Number.isFinite(value)) return DEFAULT_LIMIT;
  return Math.min(MAX_LIMIT, Math.max(1, Math.floor(value)));
}

export function normalizeIssn(value: string | null | undefined): string | null {
  const clean = (value ?? "").replace(/[^0-9X]/gi, "").toUpperCase();
  if (clean.length !== 8) return null;

  let sum = 0;
  for (let index = 0; index < 7; index += 1) {
    const digit = Number(clean[index]);
    if (!Number.isInteger(digit)) return null;
    sum += digit * (8 - index);
  }

  const remainder = (11 - (sum % 11)) % 11;
  const expected = remainder === 10 ? "X" : String(remainder);
  return clean[7] === expected ? clean : null;
}

function minPublicationYear(): number {
  const configured = Number(process.env.OPENALEX_MIN_LAST_PUBLICATION_YEAR);
  if (Number.isInteger(configured) && configured >= 1900) return configured;
  return new Date().getUTCFullYear() - 2;
}

export function acceptedSource(source: OpenAlexSource): boolean {
  return Boolean(
    source.type === "journal" &&
      normalizeIssn(source.issn_l) &&
      (source.works_count ?? 0) >= MIN_WORKS &&
      (source.last_publication_year ?? 0) >= minPublicationYear() &&
      source.display_name?.trim(),
  );
}

function safeDate(value: string | null | undefined): Date | undefined {
  if (!value) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

function topicNames(topics: OpenAlexTopic[] | null | undefined): string[] {
  return (topics ?? [])
    .map((topic) => topic.display_name?.trim())
    .filter((name): name is string => Boolean(name))
    .slice(0, 10);
}

function buildAbout(source: OpenAlexSource, topics: string[]): string | null {
  const parts = [];
  if (topics.length > 0) parts.push(`Topics: ${topics.join(", ")}.`);
  if (source.host_organization_name?.trim()) {
    parts.push(`Publisher: ${source.host_organization_name.trim()}.`);
  }
  return parts.length > 0
    ? `${parts.join(" ")} Imported from OpenAlex source metadata.`
    : null;
}

function safeFetchUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(validateExternalUrl(value, "External source URL") ?? "");
    const hostname = url.hostname.toLowerCase();
    if (
      url.username ||
      url.password ||
      hostname === "localhost" ||
      hostname === "127.0.0.1" ||
      hostname === "::1" ||
      hostname.endsWith(".internal") ||
      /^10\.|^192\.168\.|^169\.254\./.test(hostname) ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(hostname)
    ) {
      return null;
    }
    return url.toString();
  } catch {
    return null;
  }
}

async function fetchWithTimeout(url: string): Promise<Response | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), ENRICHMENT_TIMEOUT_MS);
  try {
    return await fetch(url, {
      signal: controller.signal,
      redirect: "follow",
      headers: { Accept: "text/html,application/xhtml+json,application/json" },
    });
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

function extractAbout(html: string): string | null {
  const description = html.match(
    /<meta\s+[^>]*name=["']description["'][^>]*content=["']([^"']+)["'][^>]*>/i,
  )?.[1];
  const aimsScope = html.match(
    /(?:aims?\s*(?:and|&)\s*scope|scope\s*and\s*aims?)[\s\S]{0,8_000}/i,
  )?.[0];
  const title = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1];
  const text = stripHtmlTags(description || aimsScope || title || "")
    .replace(/\s+/g, " ")
    .trim();
  return text ? text.slice(0, ABOUT_MAX_LENGTH) : null;
}

async function fetchAbout(
  homepage: string | null,
  fallback: string | null,
): Promise<{ about: string | null; sourceUrl: string | null; fetchedAt: Date | null }> {
  const safeHomepage = safeFetchUrl(homepage);
  if (!safeHomepage) {
    return { about: fallback, sourceUrl: null, fetchedAt: null };
  }

  const response = await fetchWithTimeout(safeHomepage);
  if (!response?.ok) {
    return { about: fallback, sourceUrl: safeHomepage, fetchedAt: null };
  }

  const contentType = response.headers.get("content-type") ?? "";
  if (!/html|json/i.test(contentType)) {
    return { about: fallback, sourceUrl: safeHomepage, fetchedAt: null };
  }

  const body = (await response.text()).slice(0, 100_000);
  return {
    about: extractAbout(body) ?? fallback,
    sourceUrl: safeHomepage,
    fetchedAt: new Date(),
  };
}

function indexUrl(kind: "SCOPUS" | "ABDC" | "WOS", issn: string): string | null {
  const template = process.env[`${kind}_ISSN_LOOKUP_URL_TEMPLATE`];
  return template?.replaceAll("{issn}", encodeURIComponent(issn)) ?? null;
}

async function verifyIndex(
  kind: "SCOPUS" | "ABDC" | "WOS",
  issn: string,
): Promise<{ status: IndexStatus; checkedAt: Date | null; sourceUrl: string | null }> {
  const sourceUrl = safeFetchUrl(indexUrl(kind, issn));
  if (!sourceUrl) {
    return { status: "UNAVAILABLE", checkedAt: null, sourceUrl: null };
  }

  const response = await fetchWithTimeout(sourceUrl);
  const checkedAt = new Date();
  if (!response) return { status: "UNAVAILABLE", checkedAt, sourceUrl };
  if (response.status === 404) return { status: "NOT_FOUND", checkedAt, sourceUrl };
  if (!response.ok) return { status: "UNAVAILABLE", checkedAt, sourceUrl };

  try {
    const body = await response.json() as { indexed?: boolean; found?: boolean };
    if (body.indexed === true || body.found === true) {
      return { status: "VERIFIED", checkedAt, sourceUrl };
    }
    if (body.indexed === false || body.found === false) {
      return { status: "NOT_FOUND", checkedAt, sourceUrl };
    }
  } catch {
    // A configured endpoint that does not expose an explicit boolean cannot
    // prove indexation; do not turn a successful HTTP response into VERIFIED.
  }
  return { status: "UNKNOWN", checkedAt, sourceUrl };
}

function jsonValue(value: unknown): Prisma.InputJsonValue | undefined {
  return value === undefined ? undefined : (value as Prisma.InputJsonValue);
}

async function journalData(source: OpenAlexSource, authorId: string) {
  const issn = normalizeIssn(source.issn_l);
  if (!issn || !source.display_name?.trim()) {
    throw new Error("OpenAlex source failed normalization");
  }

  const topics = topicNames(source.topics);
  const homepage = safeFetchUrl(source.homepage_url);
  const fallbackAbout = buildAbout(source, topics);
  const about = await fetchAbout(homepage, fallbackAbout);
  const [scopus, abdc, wos] = await Promise.all([
    verifyIndex("SCOPUS", issn),
    verifyIndex("ABDC", issn),
    verifyIndex("WOS", issn),
  ]);

  return {
    authorId,
    title: source.display_name.trim().slice(0, 128),
    issn,
    publisher: source.host_organization_name?.trim().slice(0, 64) || null,
    website: homepage,
    about: about.about,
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
    aboutSourceUrl: about.sourceUrl,
    aboutFetchedAt: about.fetchedAt,
    scopusIndexStatus: scopus.status,
    scopusCheckedAt: scopus.checkedAt,
    scopusSourceUrl: scopus.sourceUrl,
    abdcIndexStatus: abdc.status,
    abdcCheckedAt: abdc.checkedAt,
    abdcSourceUrl: abdc.sourceUrl,
    wosIndexStatus: wos.status,
    wosCheckedAt: wos.checkedAt,
    wosSourceUrl: wos.sourceUrl,
    isFrozen: false,
    isAnonymous: false,
  };
}

async function releaseLock(redis: RedisLike, token: string): Promise<void> {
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
      "homepage_url",
      "host_organization_name",
      "works_count",
      "cited_by_count",
      "is_oa",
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

  const response = await fetch(url, { headers });
  if (!response.ok) {
    throw new Error(`OpenAlex returned HTTP ${response.status}`);
  }
  return (await response.json()) as OpenAlexPage;
}

export async function runOpenAlexJournalImport(options?: {
  limit?: number;
  redis?: RedisLike;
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

  try {
    const limit = clampImportLimit(options?.limit);
    const cursor = (await redis.get<string>(CURSOR_KEY)) ?? "*";
    if (cursor === "done") {
      const doneAt = Number(await redis.get<string>(DONE_AT_KEY));
      if (Number.isFinite(doneAt) && Date.now() - doneAt < RESCAN_INTERVAL_MS) {
        return {
          success: true,
          fetched: 0,
          imported: 0,
          updated: 0,
          skipped: 0,
          nextCursor: null,
          complete: true,
        };
      }
      await redis.set(CURSOR_KEY, "*");
    }

    const page = await fetchPage(cursor, limit);
    const sources = page.results ?? [];
    let authorId = process.env.OPENALEX_IMPORT_AUTHOR_ID;
    if (!authorId && process.env.OPENALEX_IMPORT_AUTHOR_EMAIL) {
      const author = await prisma.user.findUnique({
        where: { email: process.env.OPENALEX_IMPORT_AUTHOR_EMAIL },
        select: { id: true },
      });
      authorId = author?.id;
    }
    if (!authorId) throw new Error("OPENALEX_IMPORT_AUTHOR_ID is not configured");

    let imported = 0;
    let updated = 0;
    let skipped = 0;

    for (const source of sources) {
      if (!acceptedSource(source)) {
        skipped += 1;
        continue;
      }

      const data = await journalData(source, authorId);
      const existing = await prisma.journal.findUnique({
        where: { openAlexId: source.id },
        select: { id: true },
      });

      if (!existing) {
        const sameIssn = await prisma.journal.findFirst({
          where: {
            issn: data.issn,
            OR: [{ openAlexId: null }, { openAlexId: { not: source.id } }],
          },
          select: { id: true },
        });
        if (sameIssn) {
          skipped += 1;
          continue;
        }
      }

      await prisma.$transaction(async (tx) => {
        const saved = await tx.journal.upsert({
          where: { openAlexId: source.id },
          create: data,
          update: data,
        });

        if (!existing) {
          await tx.user.update({
            where: { id: authorId },
            data: { journalCount: { increment: 1 } },
          });
          await tx.userActivity.create({
            data: {
              userId: authorId,
              action: "PUBLISHED",
              moduleType: "JOURNAL",
              entityId: saved.id,
              entityTitle: saved.title,
            },
          });
        }
      });

      if (existing) updated += 1;
      else imported += 1;
    }

    const nextCursor = page.meta?.next_cursor ?? null;
    if (nextCursor) {
      await redis.set(CURSOR_KEY, nextCursor);
      await redis.del(DONE_AT_KEY);
    } else {
      await redis.set(CURSOR_KEY, "done");
      await redis.set(DONE_AT_KEY, String(Date.now()));
    }
    if (sources.length > 0) revalidateContent("JOURNAL");

    return {
      success: true,
      fetched: sources.length,
      imported,
      updated,
      skipped,
      nextCursor,
      complete: !nextCursor,
    };
  } finally {
    await releaseLock(redis, token);
  }
}
