import { NextResponse } from "next/server";
import { z } from "zod";
import {
  checkRateLimit,
  getRequestIpKey,
  RATE_LIMIT_DEGRADED_ERROR,
  RATE_LIMIT_ERROR,
} from "@/lib/rate-limit";
import { searchOpenAlexPapers } from "@/lib/synth/openalex";
import { createClient } from "@/utils/supabase/server";

export const runtime = "nodejs";

const searchQuerySchema = z.object({
  q: z.string().trim().max(400).default(""),
  abdc: z.string().optional(),
  scopus: z.string().optional(),
  wos: z.string().optional(),
  yearFrom: z.coerce.number().int().min(1900).max(2100).optional(),
  yearTo: z.coerce.number().int().min(1900).max(2100).optional(),
  oa: z.enum(["true", "false"]).optional(),
  journalId: z.string().trim().max(64).optional(),
  page: z.coerce.number().int().min(1).max(50).default(1),
  perPage: z.coerce.number().int().min(10).max(100).default(25),
});

const VALID_ABDC = new Set(["A_STAR", "A", "B", "C"]);
const VALID_QUARTILE = new Set(["Q1", "Q2", "Q3", "Q4"]);
const VALID_WOS = new Set(["SCIE", "SSCI", "AHCI", "ESCI"]);

function splitCsvValid<T extends string>(
  raw: string | undefined,
  allowed: Set<string>,
): T[] {
  if (!raw) return [];
  return raw
    .split(",")
    .map((s) => s.trim().toUpperCase())
    .filter((s) => allowed.has(s)) as T[];
}

export async function GET(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const rateKey = user?.id ?? getRequestIpKey(request.headers);
  const limit = await checkRateLimit({
    namespace: "synth:search",
    key: rateKey,
    limit: user ? 45 : 20,
    window: "1 m",
    onDegraded: "open",
  });

  if (!limit.allowed) {
    return NextResponse.json(
      { error: limit.degraded ? RATE_LIMIT_DEGRADED_ERROR : RATE_LIMIT_ERROR },
      { status: limit.degraded ? 503 : 429 },
    );
  }

  const url = new URL(request.url);
  const parsed = searchQuerySchema.safeParse({
    q: url.searchParams.get("q") ?? "",
    abdc: url.searchParams.get("abdc") ?? undefined,
    scopus: url.searchParams.get("scopus") ?? undefined,
    wos: url.searchParams.get("wos") ?? undefined,
    yearFrom: url.searchParams.get("yearFrom") || undefined,
    yearTo: url.searchParams.get("yearTo") || undefined,
    oa: url.searchParams.get("oa") || undefined,
    journalId: url.searchParams.get("journalId") || undefined,
    page: url.searchParams.get("page") || 1,
    perPage: url.searchParams.get("perPage") || 25,
  });

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid search parameters." },
      { status: 400 },
    );
  }

  const { q, abdc, scopus, wos, yearFrom, yearTo, oa, journalId, page, perPage } =
    parsed.data;

  if (!q && !journalId && !abdc && !scopus && !wos) {
    return NextResponse.json(
      { error: "Enter search keywords or select a journal quality filter." },
      { status: 400 },
    );
  }

  try {
    const data = await searchOpenAlexPapers(q, {
      abdcTiers: splitCsvValid(abdc, VALID_ABDC),
      scopusQuartiles: splitCsvValid(scopus, VALID_QUARTILE),
      wosIndexes: splitCsvValid(wos, VALID_WOS),
      yearFrom,
      yearTo,
      openAccessOnly: oa === "true",
      journalIds: journalId ? [journalId] : undefined,
      page,
      perPage,
    });

    return NextResponse.json(data);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "OpenAlex search failed.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
