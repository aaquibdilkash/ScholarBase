import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ExternalLink,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import { JournalTierBadges } from "@/components/synth/JournalTierBadges";
import prisma from "@/lib/db";
import { buildMetadata, buildNoindexMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

type SummaryEntry = {
  value?: string;
  verbatimQuote?: string | null;
  isQuoteVerified?: boolean;
};

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const work = await prisma.literatureWork.findUnique({
    where: { slug },
    select: {
      title: true,
      abstract: true,
      journalName: true,
      publicationYear: true,
      isIndexable: true,
    },
  });

  if (!work) {
    return buildNoindexMetadata("Paper Not Found | ScholarBase");
  }

  if (!work.isIndexable) {
    return buildNoindexMetadata(`${work.title} | ScholarSynth`);
  }

  const desc =
    work.abstract?.slice(0, 155) ||
    `Structured methodology breakdown and verified findings for ${work.title}${
      work.journalName ? ` (${work.journalName})` : ""
    }.`;

  return buildMetadata({
    title: `${work.title} — Methodology Breakdown`,
    description: desc,
    path: `/synth/papers/${slug}`,
    type: "article",
    section: "ScholarSynth Literature",
  });
}

export default async function SynthPaperDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const work = await prisma.literatureWork.findUnique({
    where: { slug },
    include: {
      journal: { select: { id: true, title: true } },
    },
  });

  if (!work) {
    notFound();
  }

  const authors = Array.isArray(work.authorsJson)
    ? (work.authorsJson as string[])
    : [];
  const summary =
    work.structuredSummary && typeof work.structuredSummary === "object"
      ? (work.structuredSummary as Record<string, SummaryEntry>)
      : {};
  const entries = Object.entries(summary);

  return (
    <main className="mx-auto w-full max-w-4xl space-y-6 px-3 py-6 sm:px-6 sm:py-10">
      <article className="space-y-5 rounded-3xl border border-slate-200/80 bg-white/90 p-5 shadow-sm sm:p-8 dark:border-slate-800 dark:bg-slate-900/85">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <JournalTierBadges
            abdcRanking={work.abdcSnapshot}
            scopusQuartile={work.scopusSnapshot}
            wosIndex={work.wosSnapshot}
            jcrImpactFactor={work.jcrIfSnapshot}
          />
          {work.publicationYear && (
            <span className="text-xs font-semibold text-slate-500">
              Published {work.publicationYear}
            </span>
          )}
        </div>

        <h1 className="break-words text-2xl font-extrabold leading-tight text-slate-950 [overflow-wrap:anywhere] sm:text-3xl dark:text-white">
          {work.title}
        </h1>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
          <span>{authors.slice(0, 6).join(", ") || "Authors indexed via OpenAlex"}</span>
          {work.journalName && (
            <>
              <span>·</span>
              {work.journal ? (
                <Link
                  href={`/journal-finder/${work.journal.id}`}
                  className="font-semibold text-sky-700 hover:underline dark:text-sky-400"
                >
                  {work.journal.title}
                </Link>
              ) : (
                <span className="font-semibold">{work.journalName}</span>
              )}
            </>
          )}
          {work.doi && (
            <>
              <span>·</span>
              <span>DOI: {work.doi}</span>
            </>
          )}
        </div>

        {/* Actions */}
        <div className="flex flex-wrap gap-2.5 pt-1">
          <Link
            href="/synth"
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-sky-600"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Extract &amp; Add to ScholarSynth Matrix
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          {work.oaPdfUrl && (
            <a
              href={work.oaPdfUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600/10 px-4 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-600/20 dark:text-emerald-300"
            >
              Read Legal Open Access PDF <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
          {work.landingUrl && (
            <a
              href={work.landingUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
            >
              Publisher Record <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
        </div>

        {/* Structured Methodology Breakdown */}
        {entries.length > 0 && (
          <section className="space-y-3 border-t border-slate-200 pt-5 dark:border-slate-800">
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-950 dark:text-white">
              <BookOpen className="h-4 w-4 text-sky-600" />
              Structured Methodology &amp; Evidence Breakdown
            </h2>
            <div className="grid gap-3 sm:grid-cols-2">
              {entries.map(([key, item]) => (
                <div
                  key={key}
                  className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/70"
                >
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-slate-400">
                      {key.replace(/_/g, " ")}
                    </span>
                    {item.isQuoteVerified ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600">
                        <CheckCircle2 className="h-3 w-3" />
                        Verified Quote
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-600">
                        <ShieldAlert className="h-3 w-3" />
                        Summary
                      </span>
                    )}
                  </div>
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                    {item.value || "Not reported"}
                  </p>
                  {item.verbatimQuote && (
                    <blockquote className="mt-2 border-l-2 border-sky-500/40 pl-2.5 text-xs italic text-slate-600 dark:text-slate-400">
                      &ldquo;{item.verbatimQuote}&rdquo;
                    </blockquote>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {work.abstract && (
          <section className="space-y-2 border-t border-slate-200 pt-5 dark:border-slate-800">
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
              Abstract
            </h2>
            <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
              {work.abstract}
            </p>
          </section>
        )}
      </article>
    </main>
  );
}
