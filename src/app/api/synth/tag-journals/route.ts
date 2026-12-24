import { NextResponse } from "next/server";
import { z } from "zod";
import {
  checkRateLimit,
  getRequestIpKey,
  RATE_LIMIT_ERROR,
} from "@/lib/rate-limit";
import {
  matchJournalTiersForBatch,
  resolveJournalTierBadge,
} from "@/lib/synth/journal-tiers";
import type { JournalTierBadge } from "@/lib/synth/types";

export const runtime = "nodejs";

const tagRequestSchema = z.object({
  items: z
    .array(
      z.object({
        index: z.number().int().min(0).max(2000),
        issn: z.string().trim().max(32).nullable().optional(),
        issns: z.array(z.string().trim().max(32)).max(6).optional(),
        journalTitle: z.string().trim().max(300).nullable().optional(),
        openAlexSourceId: z.string().trim().max(64).nullable().optional(),
      }),
    )
    .max(500),
});

export async function POST(request: Request) {
  const limit = await checkRateLimit({
    namespace: "synth:tag-journals",
    key: getRequestIpKey(request.headers),
    limit: 30,
    window: "1 m",
    onDegraded: "open",
  });

  if (!limit.allowed) {
    return NextResponse.json({ error: RATE_LIMIT_ERROR }, { status: 429 });
  }

  const body: unknown = await request.json().catch(() => null);
  const parsed = tagRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid journal tagging payload (max 500 records per batch)." },
      { status: 400 },
    );
  }

  const lookup = await matchJournalTiersForBatch({
    openAlexSourceIds: parsed.data.items.map((i) => i.openAlexSourceId),
    issns: parsed.data.items.flatMap((i) => [i.issn, ...(i.issns ?? [])]),
    titles: parsed.data.items.map((i) => i.journalTitle),
  });
  const matches: Record<number, JournalTierBadge> = {};

  for (const item of parsed.data.items) {
    const badge = resolveJournalTierBadge(lookup, {
      openAlexSourceId: item.openAlexSourceId,
      issns: [item.issn, ...(item.issns ?? [])],
      journalTitle: item.journalTitle,
    });
    if (badge) {
      matches[item.index] = badge;
    }
  }

  return NextResponse.json({ matches });
}
