import { getCurrentUser } from "@/lib/auth";
import prisma from "@/lib/db";
import { NextResponse } from "next/server";

import { getExportJob } from "@/lib/exports/job";
import { createSignedExportUrl } from "@/lib/exports/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const job = await getExportJob(id);
  if (!job || job.userId !== user.id) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  if (job.status !== "DONE" || !job.objectPath) {
    return NextResponse.json({ status: job.status, error: job.error ?? null });
  }

  // Build a human-friendly filename instead of exposing the raw job CUID.
  let downloadName: string | undefined;
  if (job.kind === "SURVEY") {
    const params = (job.params ?? {}) as Record<string, unknown>;
    const surveyId = typeof params.surveyId === "string" ? params.surveyId : "";
    const format = params.format === "numeric_csv"
      ? "numeric_csv"
      : params.format === "csv"
        ? "csv"
        : "xlsx";
    const ext = format === "xlsx" ? "xlsx" : "csv";
    const suffix = format === "numeric_csv" ? "_numeric" : "";
    if (surveyId) {
      const survey = await prisma.researchSurvey.findUnique({
        where: { id: surveyId },
        select: { title: true },
      });
      const slug = (survey?.title ?? "survey")
        .trim()
        .replace(/[^a-zA-Z0-9]+/g, "_")
        .replace(/^_+|_+$/g, "")
        .slice(0, 48) || "survey";
      downloadName = `ScholarBase_${slug}${suffix}.${ext}`;
    }
  }

  const signedUrl = await createSignedExportUrl(job.objectPath, downloadName);
  if (!signedUrl) {
    return NextResponse.json({ error: "Could not create download link" }, { status: 500 });
  }
  return NextResponse.json({ status: "DONE", downloadUrl: signedUrl });
}
