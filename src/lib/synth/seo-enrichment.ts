import { randomBytes } from "node:crypto";
import { Redis } from "@upstash/redis";
import prisma from "@/lib/db";
import { createSynthSlug } from "./access";
import { EXTRACTION_PRESETS } from "./constants";
import { extractGroundedMatrixCells } from "./extractor";
import { extractOaPdfInMemory } from "./oa-resolver";
import { searchOpenAlexPapers } from "./openalex";
import { hasRankedJournalQuality, mergeStructuredSummaries } from "./paper-seo";
import type { ExtractedCellPayload, PaperCandidate } from "./types";

const LOCK_KEY = "synth:seo-enrich:lock";
const CURSOR_KEY = "synth:seo-enrich:cursor";
const COOLDOWN_KEY = "synth:seo-enrich:cooldown";
const LOCK_TTL_MS = 10 * 60 * 1000;
const COOLDOWN_TTL_SEC = 6 * 60 * 60; // 6 hours backoff on Gemini 429
const DEFAULT_LIMIT = 2;
const MAX_LIMIT = 5;

export type SynthSeoEnrichResult =
  | {
      success: true;
      processed: number;
      promotedIndexable: number;
      enrichedNoindex: number;
      skippedReason?: string;
    }
  | { success: false; reason: "locked" | "redis_unavailable" | "cooldown" };

export function clampSeoEnrichLimit(raw: number | undefined): number {
  if (raw === undefined || !Number.isFinite(raw)) return DEFAULT_LIMIT;
  return Math.min(MAX_LIMIT, Math.max(1, Math.floor(raw)));
}

/**
 * Pure gate deciding whether a background-enriched paper is strong enough to
 * expose to Google search (`/synth/papers/[slug]`). Requires a top journal
 * quality tier badge AND at least 3 deterministically verified verbatim quotes.
 */
export function shouldPromoteWorkIndexable(
  candidate: PaperCandidate,
  cells: ExtractedCellPayload[],
): boolean {
  if (!hasRankedJournalQuality(candidate.journalTier)) return false;
  const verifiedCount = cells.filter((c) => c.isQuoteVerified).length;
  return verifiedCount >= 3;
}

export async function runSynthSeoEnrichment(options?: {
  limit?: number;
}): Promise<SynthSeoEnrichResult> {
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  if (!geminiKey) {
    return {
      success: true,
      processed: 0,
      promotedIndexable: 0,
      enrichedNoindex: 0,
      skippedReason: "missing_gemini_key",
    };
  }

  let redis: Redis;
  try {
    redis = Redis.fromEnv();
  } catch {
    return { success: false, reason: "redis_unavailable" };
  }

  const inCooldown = await redis.get<string>(COOLDOWN_KEY).catch(() => null);
  if (inCooldown) {
    return { success: false, reason: "cooldown" };
  }

  const token = randomBytes(16).toString("hex");
  const acquired = await redis.set(LOCK_KEY, token, {
    nx: true,
    px: LOCK_TTL_MS,
  });
  if (acquired !== "OK") {
    return { success: false, reason: "locked" };
  }

  const limit = clampSeoEnrichLimit(options?.limit);
  let processed = 0;
  let promotedIndexable = 0;
  let enrichedNoindex = 0;

  try {
    const cursorRaw = await redis.get<number>(CURSOR_KEY).catch(() => 0);
    const offset = Number.isFinite(cursorRaw) && (cursorRaw ?? 0) >= 0 ? Number(cursorRaw) : 0;

    // Select top-ranked journals with OpenAlex IDs using populated /data tiers
    // (ABDC A*/A, SJR Q1, JCR Q1, plus Scopus Q1 when added in future).
    const topJournals = await prisma.journal.findMany({
      where: {
        isDeleted: false,
        openAlexId: { not: null },
        OR: [
          { abdcRanking: { in: ["A_STAR", "A"] } },
          { sjrQuartile: "Q1" },
          { jcrQuartile: "Q1" },
          { scopusQuartile: "Q1" },
        ],
      },
      select: { id: true },
      orderBy: [{ openAlexCitedByCount: "desc" }, { trendingScore: "desc" }, { id: "asc" }],
      skip: offset,
      take: 10,
    });

    const nextOffset = topJournals.length < 10 ? 0 : offset + 10;
    await redis.set(CURSOR_KEY, nextOffset).catch(() => {});

    if (topJournals.length === 0) {
      return {
        success: true,
        processed: 0,
        promotedIndexable: 0,
        enrichedNoindex: 0,
        skippedReason: "no_top_journals",
      };
    }

    const search = await searchOpenAlexPapers("", {
      journalIds: topJournals.map((j) => j.id),
      openAccessOnly: true,
      yearFrom: 2020,
      perPage: 25,
    });

    const oaCandidates = search.results.filter((c) => Boolean(c.oaPdfUrl && c.openAlexId));
    if (oaCandidates.length === 0) {
      return {
        success: true,
        processed: 0,
        promotedIndexable: 0,
        enrichedNoindex: 0,
        skippedReason: "no_oa_candidates",
      };
    }

    const existing = await prisma.literatureWork.findMany({
      where: {
        openAlexId: {
          in: oaCandidates
            .map((c) => c.openAlexId)
            .filter((id): id is string => Boolean(id)),
        },
        isEnriched: true,
      },
      select: { openAlexId: true },
    });
    const alreadyEnriched = new Set(existing.map((e) => e.openAlexId));

    const queue = oaCandidates
      .filter((c) => c.openAlexId && !alreadyEnriched.has(c.openAlexId))
      .slice(0, limit);

    const columns = EXTRACTION_PRESETS.empirical_quant.columns;

    for (const candidate of queue) {
      if (!candidate.oaPdfUrl || !candidate.openAlexId) continue;

      let textResult: Awaited<ReturnType<typeof extractOaPdfInMemory>>;
      try {
        textResult = await extractOaPdfInMemory(candidate.oaPdfUrl);
      } catch {
        continue;
      }

      let cells: ExtractedCellPayload[];
      try {
        cells = await extractGroundedMatrixCells({
          title: candidate.title,
          sourceText: textResult.cleanedText,
          sourceBasis: "OA_URL",
          columns,
          apiKey: geminiKey,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : "";
        if (msg.includes("429") || msg.toLowerCase().includes("rate limit")) {
          await redis
            .set(COOLDOWN_KEY, "1", { ex: COOLDOWN_TTL_SEC })
            .catch(() => {});
          break;
        }
        continue;
      }

      const isIndexable = shouldPromoteWorkIndexable(candidate, cells);
      const summarySnapshot = cells.reduce<
        Record<string, { value: string; verbatimQuote: string | null; isQuoteVerified: boolean }>
      >((acc, cell) => {
        acc[cell.columnKey] = {
          value: cell.value,
          verbatimQuote: cell.verbatimQuote,
          isQuoteVerified: cell.isQuoteVerified,
        };
        return acc;
      }, {});

      const existingWork = await prisma.literatureWork.findUnique({
        where: { openAlexId: candidate.openAlexId },
        select: { structuredSummary: true, slug: true },
      });
      const mergedSummary = mergeStructuredSummaries(
        existingWork?.structuredSummary,
        summarySnapshot,
      );

      await prisma.literatureWork.upsert({
        where: { openAlexId: candidate.openAlexId },
        create: {
          openAlexId: candidate.openAlexId,
          doi: candidate.doi,
          slug: createSynthSlug(candidate.title),
          title: candidate.title,
          authorsJson: candidate.authors,
          publicationYear: candidate.publicationYear,
          abstract: candidate.abstract,
          journalName: candidate.journalName,
          journalIssn: candidate.journalIssn,
          journalId: candidate.journalTier?.journalId ?? null,
          abdcSnapshot: candidate.journalTier?.abdcRanking ?? null,
          scopusSnapshot: candidate.journalTier?.scopusQuartile ?? null,
          wosSnapshot: candidate.journalTier?.wosIndex ?? null,
          jcrIfSnapshot: candidate.journalTier?.jcrImpactFactor ?? null,
          oaPdfUrl: candidate.oaPdfUrl,
          landingUrl: candidate.landingUrl,
          citationCount: candidate.citationCount,
          referencedCount: candidate.referencedCount,
          referencedWorks: candidate.referencedWorks,
          isEnriched: true,
          isIndexable,
          structuredSummary: mergedSummary,
          enrichedAt: new Date(),
        },
        update: {
          isEnriched: true,
          isIndexable,
          slug: existingWork?.slug ?? createSynthSlug(candidate.title),
          structuredSummary: mergedSummary,
          enrichedAt: new Date(),
        },
      });

      processed++;
      if (isIndexable) promotedIndexable++;
      else enrichedNoindex++;
    }

    return {
      success: true,
      processed,
      promotedIndexable,
      enrichedNoindex,
    };
  } finally {
    const current = await redis.get<string>(LOCK_KEY).catch(() => null);
    if (current === token) {
      await redis.del(LOCK_KEY).catch(() => {});
    }
  }
}
