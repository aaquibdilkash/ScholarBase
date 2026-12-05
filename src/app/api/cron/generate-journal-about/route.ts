import { NextRequest, NextResponse } from "next/server";

import { verifyCronSecret } from "@/lib/cron";
import {
  JournalAboutProviderError,
  runJournalAboutGeneration,
} from "@/lib/openalex/generate-journal-about";

export const runtime = "nodejs";
export const revalidate = 0;

function parseLimit(value: string | null): number | undefined {
  if (!value) return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

export async function GET(request: NextRequest) {
  if (!(await verifyCronSecret())) {
    return NextResponse.json(
      { success: false, error: "Unauthorized" },
      { status: 401 },
    );
  }

  try {
    const result = await runJournalAboutGeneration({
      limit: parseLimit(request.nextUrl.searchParams.get("limit")),
    });
    if (!result.success) {
      return NextResponse.json(
        { success: false, error: result.reason },
        { status: result.reason === "locked" ? 409 : 503 },
      );
    }

    return NextResponse.json(result);
  } catch (error) {
    console.error("[cron/generate-journal-about]", error);
    if (error instanceof JournalAboutProviderError) {
      return NextResponse.json(
        {
          success: false,
          error: "Gemini request failed",
          upstreamStatus: error.status,
        },
        { status: 502 },
      );
    }
    return NextResponse.json(
      { success: false, error: "Journal About generation failed" },
      { status: 500 },
    );
  }
}
