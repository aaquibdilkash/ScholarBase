import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, BookOpenCheck, ChevronLeft, ChevronRight, Sparkles } from "lucide-react";
import { JsonLd } from "@/components/seo/JsonLd";
import { AnalyzedPaperCardItem } from "@/components/synth/AnalyzedPaperCardItem";
import { SynthPapersFilterBar } from "@/components/synth/SynthPapersFilterBar";
import { SITE_URL } from "@/constants/seo";
import { JOURNAL_FILTER_SPEC } from "@/lib/list-filters/journal";
import { buildFilterHref, parseFilterParams } from "@/lib/list-filters/parse";
import { buildBreadcrumbList } from "@/lib/schema";
import { buildMetadata, buildNoindexMetadata } from "@/lib/seo";
import { listIndexablePapers } from "@/lib/synth/papers";

export const dynamic = "force-dynamic";

const QUICK_TIER_LINKS = [
  { label: "ABDC A* Papers", href: "/synth/papers?abdc=A_STAR" },
  { label: "ABDC A Papers", href: "/synth/papers?abdc=A" },
  { label: "SJR Q1 Papers", href: "/synth/papers?sjr=Q1" },
  { label: "JCR Q1 Papers", href: "/synth/papers?jcr=Q1" },
  { label: "Web of Science Indexed", href: "/synth/papers?wos=INDEXED" },
  { label: "Diamond OA Journals", href: "/synth/papers?oa=DIAMOND" },
] as const;

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}): Promise<Metadata> {
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q.trim() : "";
  if (q) {
    return buildNoindexMetadata(`Search: ${q} — Analyzed Papers | ScholarBase`);
  }

  return buildMetadata({
    title: "Analyzed Top-Tier Research Papers & Methodology Breakdowns",
    description:
      "Browse structured methodology breakdowns, software/tools, sample sizes, findings, and research gaps from ABDC, SJR Q1, JCR Q1, and Web of Science papers with verified verbatim quotes.",
    path: "/synth/papers",
    section: "ScholarSynth Papers",
    keywords: [
      "systematic literature review matrix",
      "ABDC A* papers methodology",
      "SJR Q1 JCR Q1 paper breakdown",
      "research paper dataset sample size",
      "verified verbatim quote paper summary",
    ],
  });
}

export default async function SynthPapersHubPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const query = typeof params.q === "string" ? params.q.trim() : "";
  const sort = params.sort === "cited" ? "cited" : "recent";
  const pageRaw = typeof params.page === "string" ? Number(params.page) : 1;
  const currentPage = Number.isFinite(pageRaw) && pageRaw >= 1 ? Math.floor(pageRaw) : 1;
  const initialFilters = parseFilterParams(JOURNAL_FILTER_SPEC, params);

  const data = await listIndexablePapers({
    query,
    filters: initialFilters,
    sort,
    page: currentPage,
    pageSize: 20,
  });

  const breadcrumbSchema = buildBreadcrumbList([
    { name: "Home", path: "/" },
    { name: "ScholarSynth", path: "/synth" },
    { name: "Analyzed Papers", path: "/synth/papers" },
  ]);

  const collectionSchema = {
    "@type": "CollectionPage",
    name: "ScholarSynth Analyzed Top-Tier Research Papers",
    url: `${SITE_URL}/synth/papers`,
    description:
      "Public archive of full-text verified methodology breakdowns, datasets, tools, and research gaps from top-ranked academic journals.",
  };

  const pageHref = (targetPage: number) => {
    const nextParams = new URLSearchParams();
    if (query) nextParams.set("q", query);
    if (targetPage > 1) nextParams.set("page", String(targetPage));
    return buildFilterHref(
      "/synth/papers",
      nextParams.toString(),
      JOURNAL_FILTER_SPEC,
      initialFilters,
      sort === "cited" ? "cited" : "",
    );
  };

  return (
    <main className="mx-auto w-full max-w-6xl space-y-6 px-3 py-6 sm:px-6 sm:py-8">
      <JsonLd data={[collectionSchema, breadcrumbSchema]} />

      <header className="space-y-4 rounded-3xl border border-slate-200/80 bg-white/90 p-5 shadow-xs sm:p-7 dark:border-slate-800 dark:bg-slate-900/85">
        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-slate-500">
          <Link href="/synth" className="font-medium hover:text-sky-700 dark:hover:text-sky-400">
            ScholarSynth
          </Link>
          <span>/</span>
          <span className="font-semibold text-slate-800 dark:text-slate-200">
            Analyzed Papers
          </span>
        </nav>

        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-500/10 px-3 py-1 text-xs font-semibold text-sky-700 dark:text-sky-300">
              <BookOpenCheck className="h-3.5 w-3.5" />
              Verified Methodology &amp; Evidence Directory
            </span>
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-950 sm:text-3xl dark:text-white">
              Top-Tier Research Paper Breakdowns
            </h1>
            <p className="max-w-2xl text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              Explore quote-verified methods, software tools, sample sizes, key findings, and
              research gaps extracted from ABDC, SJR, JCR, Scopus, and Web of Science journals.
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5 lg:shrink-0">
            <Link
              href="/synth"
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 sm:text-sm dark:bg-sky-600 dark:hover:bg-sky-500"
            >
              <Sparkles className="h-4 w-4" />
              Open ScholarSynth
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/journal-finder"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 sm:text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            >
              Journal Directory
            </Link>
          </div>
        </div>

        {/* Crawlable quick category links for search engines & fast 1-click browsing */}
        <div className="flex flex-wrap gap-1.5 border-t border-slate-100 pt-3 dark:border-slate-800">
          {QUICK_TIER_LINKS.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700 transition hover:bg-sky-500/10 hover:text-sky-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:text-sky-300"
            >
              {item.label}
            </Link>
          ))}
        </div>
      </header>

      <SynthPapersFilterBar
        initialQuery={query}
        initialFilters={initialFilters}
        initialSort={sort}
      />

      <section aria-label="Analyzed papers list" className="space-y-4">
        <div className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-400">
          <span>
            {data.totalCount.toLocaleString()} indexed breakdown
            {data.totalCount === 1 ? "" : "s"}
          </span>
          {data.totalPages > 1 && (
            <span>
              Page {data.page} of {data.totalPages}
            </span>
          )}
        </div>

        {data.papers.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-slate-300 bg-white/75 p-10 text-center dark:border-slate-700 dark:bg-slate-900/60">
            <BookOpenCheck className="mx-auto h-8 w-8 text-slate-400" />
            <h2 className="mt-3 text-base font-bold text-slate-900 dark:text-white">
              No analyzed papers match these filters yet
            </h2>
            <p className="mx-auto mt-1 max-w-md text-xs text-slate-600 dark:text-slate-400">
              Try clearing a filter, or extract a paper inside ScholarSynth to generate a verified
              methodology breakdown automatically.
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <Link
                href="/synth/papers"
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                Reset Filters
              </Link>
              <Link
                href="/synth"
                className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white dark:bg-sky-600"
              >
                Launch ScholarSynth
              </Link>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {data.papers.map((paper) => (
              <AnalyzedPaperCardItem key={paper.id} paper={paper} />
            ))}
          </div>
        )}

        {data.totalPages > 1 && (
          <nav
            aria-label="Pagination"
            className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white/85 px-4 py-3 text-xs font-semibold dark:border-slate-800 dark:bg-slate-900/80"
          >
            {data.page > 1 ? (
              <Link
                href={pageHref(data.page - 1)}
                className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <ChevronLeft className="h-4 w-4" />
                Previous
              </Link>
            ) : (
              <span className="inline-flex items-center gap-1 px-2.5 py-1.5 text-slate-400">
                <ChevronLeft className="h-4 w-4" />
                Previous
              </span>
            )}

            <span className="text-slate-600 dark:text-slate-400">
              Page {data.page} / {data.totalPages}
            </span>

            {data.page < data.totalPages ? (
              <Link
                href={pageHref(data.page + 1)}
                className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Next
                <ChevronRight className="h-4 w-4" />
              </Link>
            ) : (
              <span className="inline-flex items-center gap-1 px-2.5 py-1.5 text-slate-400">
                Next
                <ChevronRight className="h-4 w-4" />
              </span>
            )}
          </nav>
        )}
      </section>
    </main>
  );
}
