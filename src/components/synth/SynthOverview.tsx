import Link from "next/link";
import {
  ArrowRight,
  BookOpenCheck,
  CheckCircle2,
  FileCheck2,
  GitBranch,
  Lock,
  Search,
} from "lucide-react";

const WORKFLOW_STEPS = [
  {
    step: "1",
    title: "Search 7 Free DBs",
    desc: "OpenAlex, Semantic Scholar, PubMed, Europe PMC, Crossref, DOAJ & arXiv — plus .ris/.bib/.nbib/.ciw imports.",
  },
  {
    step: "2",
    title: "Screen (PRISMA 2020)",
    desc: "Blind dual-screening, Adjudicator role, MiniLM active learning, green/red keyword highlights & snowballing.",
  },
  {
    step: "3",
    title: "Extract & Appraise",
    desc: "Local zero-byte PDF parsing, verbatim-quote matrix, 7 RoB instruments with per-domain rationales & 5-provider BYOK.",
  },
  {
    step: "4",
    title: "Synthesize & Archive",
    desc: "Forest & Funnel plots, Effect Size Calc, GRADE table, 2D Evidence Gap Map, Word/Excel exports & Zenodo DOI.",
  },
];

const PILLARS = [
  {
    icon: <Search className="h-5 w-5 text-sky-600" />,
    title: "7 Live Free Databases",
    desc: "Search OpenAlex, Semantic Scholar, PubMed, Europe PMC, Crossref, DOAJ, and arXiv with ABDC, Scopus, WoS & JCR journal-quality filters.",
  },
  {
    icon: <CheckCircle2 className="h-5 w-5 text-emerald-600" />,
    title: "PRISMA 2020 & Blind Dual-Screening",
    desc: "Two-stage screening (Title/Abstract → Full-Text) with Adjudicator role, Cohen's κ agreement, and immutable PRISMA-S audit logs.",
  },
  {
    icon: <Lock className="h-5 w-5 text-amber-600" />,
    title: "Zero-Liability Local PDF Parsing",
    desc: "Drop paywalled university PDFs directly in your browser—parsed 100% locally on your device so copyrighted files never touch our servers.",
  },
  {
    icon: <FileCheck2 className="h-5 w-5 text-purple-600" />,
    title: "Verbatim-Quote Matrix & RoB / GRADE",
    desc: "Extract structured columns with verified quotes, appraise studies across 7 RoB instruments with rationales, and build Forest/Funnel/Gap Maps.",
  },
  {
    icon: <GitBranch className="h-5 w-5 text-rose-600" />,
    title: "Backward & Forward Snowballing",
    desc: "Pull referenced works and citing papers on any record, auto-deduplicated against your review queue and badged with ABDC/Scopus tiers.",
  },
  {
    icon: <BookOpenCheck className="h-5 w-5 text-indigo-600" />,
    title: "100% Free + 5-Provider BYOK + Zenodo DOI",
    desc: "Start free, plug in Gemini/OpenAI/Anthropic/OpenRouter/Groq keys, and mint a citable Zenodo DOI for your PRISMA audit package.",
  },
];

/**
 * Shared Server Component rendered on `/synth?tab=about` and below the empty
 * state on `/synth` when a visitor is logged out or has 0 review projects.
 */
export function SynthOverview() {
  return (
    <div className="space-y-8">
      {/* 4-Step End-to-End Flow */}
      <section className="space-y-4">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
          <h2 className="text-xl font-bold text-slate-950 sm:text-2xl dark:text-white">
            How Scholar Synth Works
          </h2>
          <Link
            href="/synth?tab=query"
            prefetch={false}
            className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 hover:underline dark:text-sky-400 sm:text-sm"
          >
            Try Query Builder
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {WORKFLOW_STEPS.map((item) => (
            <div
              key={item.step}
              className="rounded-3xl border border-slate-200/80 bg-white/85 p-4 dark:border-slate-800 dark:bg-slate-900/80"
            >
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-slate-950 text-xs font-bold text-white dark:bg-sky-600">
                {item.step}
              </span>
              <h3 className="mt-3 text-sm font-bold text-slate-950 dark:text-white sm:text-base">
                {item.title}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                {item.desc}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Free vs Paid Trust Bar */}
      <div className="flex flex-col gap-3 rounded-3xl border border-emerald-500/25 bg-emerald-500/5 p-5 sm:flex-row sm:items-center sm:justify-between dark:bg-emerald-950/20">
        <div className="space-y-1">
          <p className="text-sm font-bold text-emerald-950 dark:text-emerald-200">
            Built to replace expensive SLR subscriptions — at $0
          </p>
          <p className="text-xs text-emerald-900/80 dark:text-emerald-300/80 sm:text-sm">
            <strong>Scholar Synth: $0</strong> (local PDFs + 5-provider BYOK + Zenodo DOI) vs.{" "}
            Covidence ($339/review/yr) · Research Gold ($49/mo) · Elicit Pro ($49/mo) · Rayyan (paid AI)
          </p>
        </div>
        <Link
          href="/synth/add"
          prefetch={false}
          className="inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 sm:text-sm"
        >
          Start Free Review
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {/* 6 Feature Pillars */}
      <section className="space-y-4">
        <h2 className="text-xl font-bold text-slate-950 sm:text-2xl dark:text-white">
          Why Scholars Switch to Scholar Synth
        </h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {PILLARS.map((item) => (
            <div
              key={item.title}
              className="rounded-3xl border border-slate-200/80 bg-white/85 p-5 dark:border-slate-800 dark:bg-slate-900/80"
            >
              <div className="mb-3 inline-flex rounded-2xl bg-slate-100 p-2.5 dark:bg-slate-800">
                {item.icon}
              </div>
              <h3 className="text-base font-bold text-slate-950 dark:text-white">
                {item.title}
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600 sm:text-sm dark:text-slate-300">
                {item.desc}
              </p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
