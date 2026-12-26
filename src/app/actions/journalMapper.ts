"use server";

import prisma from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { allowSearchRequest } from "@/lib/search-rate-limit";
import { formatIssn, isValidIssn, normalizeIssn } from "@/lib/publishing/identifiers";
import { MAX_MAPPER_ENTRIES } from "@/lib/journal-export";

export type MappedJournalEntry = {
  input: string;
  matched: boolean;
  id?: string;
  title?: string;
  publisher?: string | null;
  issn?: string | null;
  scopusIndexStatus?: string;
  scopusDataVersion?: string | null;
  wosIndex?: string;
  jcrImpactFactor?: number | null;
  jcrQuartile?: string;
  jcrYear?: number | null;
  sjrScore?: number | null;
  sjrQuartile?: string;
  sjrYear?: number | null;
  abdcRanking?: string;
  abdcYear?: number | null;
  openAccess?: string;
  openAlexDoajListed?: boolean | null;
  doajHasApc?: boolean | null;
  doajApcAmount?: string | null;
  doajHasWaiverPolicy?: boolean | null;
};

/**
 * Batch-maps up to 100 ISSNs or journal titles to ScholarBase's unified
 * indexing metadata in a single indexed database query.
 */
export async function batchMapJournals(
  rawEntries: string[],
): Promise<{ success: boolean; error?: string; rows?: MappedJournalEntry[] }> {
  if (!Array.isArray(rawEntries)) {
    return { success: false, error: "Please provide a list of ISSNs or titles." };
  }

  const user = await getCurrentUser();
  if (!(await allowSearchRequest("journal-mapper", user?.id))) {
    return { success: false, error: "Too many requests. Please try again in a moment." };
  }

  const entries = rawEntries
    .map((entry) => (typeof entry === "string" ? entry.trim() : ""))
    .filter(Boolean)
    .slice(0, MAX_MAPPER_ENTRIES);

  if (entries.length === 0) {
    return { success: true, rows: [] };
  }

  const issnCandidates = new Set<string>();
  const titleCandidates = new Set<string>();

  for (const entry of entries) {
    const cleaned = normalizeIssn(entry);
    if (cleaned && isValidIssn(cleaned)) {
      issnCandidates.add(formatIssn(cleaned));
      issnCandidates.add(cleaned);
    } else if (entry.length >= 3 && entry.length <= 200) {
      titleCandidates.add(entry);
    }
  }

  const orClauses: Record<string, unknown>[] = [];
  if (issnCandidates.size > 0) {
    const list = [...issnCandidates];
    orClauses.push(
      { issn: { in: list } },
      { printIssn: { in: list } },
      { electronicIssn: { in: list } },
    );
  }
  if (titleCandidates.size > 0) {
    orClauses.push(
      ...[...titleCandidates].map((title) => ({
        title: { equals: title, mode: "insensitive" as const },
      })),
    );
  }

  if (orClauses.length === 0) {
    return {
      success: true,
      rows: entries.map((input) => ({ input, matched: false })),
    };
  }

  const found = await prisma.journal.findMany({
    where: {
      isDeleted: false,
      OR: orClauses,
    },
    select: {
      id: true,
      title: true,
      publisher: true,
      issn: true,
      printIssn: true,
      electronicIssn: true,
      scopusIndexStatus: true,
      scopusDataVersion: true,
      wosIndex: true,
      jcrImpactFactor: true,
      jcrQuartile: true,
      jcrYear: true,
      sjrScore: true,
      sjrQuartile: true,
      sjrYear: true,
      abdcRanking: true,
      abdcYear: true,
      openAccess: true,
      openAlexDoajListed: true,
      doajHasApc: true,
      doajApcAmount: true,
      doajHasWaiverPolicy: true,
    },
    take: MAX_MAPPER_ENTRIES * 2,
  });

  const byIssn = new Map<string, (typeof found)[number]>();
  const byTitle = new Map<string, (typeof found)[number]>();
  for (const journal of found) {
    for (const raw of [journal.issn, journal.printIssn, journal.electronicIssn]) {
      if (!raw) continue;
      const norm = normalizeIssn(raw);
      if (norm && !byIssn.has(norm)) byIssn.set(norm, journal);
    }
    const lowerTitle = journal.title.trim().toLowerCase();
    if (!byTitle.has(lowerTitle)) byTitle.set(lowerTitle, journal);
  }

  const rows: MappedJournalEntry[] = entries.map((input) => {
    const norm = normalizeIssn(input);
    const hit =
      (norm && byIssn.get(norm)) ||
      byTitle.get(input.toLowerCase()) ||
      undefined;
    if (!hit) return { input, matched: false };
    return {
      input,
      matched: true,
      id: hit.id,
      title: hit.title,
      publisher: hit.publisher,
      issn: hit.issn ?? hit.printIssn ?? hit.electronicIssn,
      scopusIndexStatus: hit.scopusIndexStatus,
      scopusDataVersion: hit.scopusDataVersion,
      wosIndex: hit.wosIndex,
      jcrImpactFactor: hit.jcrImpactFactor,
      jcrQuartile: hit.jcrQuartile,
      jcrYear: hit.jcrYear,
      sjrScore: hit.sjrScore,
      sjrQuartile: hit.sjrQuartile,
      sjrYear: hit.sjrYear,
      abdcRanking: hit.abdcRanking,
      abdcYear: hit.abdcYear,
      openAccess: hit.openAccess,
      openAlexDoajListed: hit.openAlexDoajListed,
      doajHasApc: hit.doajHasApc,
      doajApcAmount: hit.doajApcAmount,
      doajHasWaiverPolicy: hit.doajHasWaiverPolicy,
    };
  });

  return { success: true, rows };
}
