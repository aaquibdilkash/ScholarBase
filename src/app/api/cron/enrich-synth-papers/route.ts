import { NextRequest, NextResponse } from "next/server";
import { verifyCronSecret } from "@/lib/cron";
import { runSynthSeoEnrichment } from "@/lib/synth/seo-enrichment";

export const runtime = "nodejs";
export const revalidate = 0;

function parseLimit(value: string | null): number | undefined {
  if (!value) return undefined;
  const n = Number(value);
  return Number.isFinite(n) ? n : undefined;
}

export async function GET(request: NextRequest) {
  if (!(await verifyCronSecret())) {
    return NextResponse.json(
      { success: false, error: "Unauthorized" },
      { status: 401 },
    );
  }

  try {
    const result = await runSynthSeoEnrichment({
      limit: parseLimit(request.nextUrl.searchParams.get("limit")),
    });

    if (!result.success) {
      const status =
        result.reason === "locked" ? 409 : result.reason === "cooldown" ? 429 : 503;
      return NextResponse.json({ success: false, error: result.reason }, { status });
    }

    return NextResponse.json(result);
  } catch (err) {
    console.error("[cron/enrich-synth-papers]", err);
    return NextResponse.json(
      { success: false, error: "ScholarSynth enrichment cron failed" },
      { status: 500 },
    );
  }
}
