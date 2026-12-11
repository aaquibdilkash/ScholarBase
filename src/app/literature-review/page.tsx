import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  BookOpenCheck,
  CheckCircle2,
  FileCheck2,
  GitBranch,
  Lock,
  Search,
  Sparkles,
} from "lucide-react";
import { FreeToolsSuite } from "@/components/synth/FreeToolsSuite";
import { SEO_PAGES } from "@/constants/seo";
import { buildMetadata } from "@/lib/seo";

export const metadata: Metadata = buildMetadata({
  title: SEO_PAGES.literatureReview.title,
  description: SEO_PAGES.literatureReview.description,
  path: SEO_PAGES.literatureReview.path,
  section: SEO_PAGES.literatureReview.section,
  keywords: [
    "PRISMA 2020 literature review tool",
    "ABDC journal filter OpenAlex",
    "Scopus Q1 literature matrix",
    "RIS BibTeX journal ranking tagger",
    "systematic literature review software free",
    "ScholarSynth",
  ],
});

const PILLARS = [
  {
    icon: <Search className="h-5 w-5 text-sky-600" />,
    title: "Journal-Quality-Aware Search",
    desc: "Filter OpenAlex works directly by ABDC (A*/A/B), Scopus (Q1–Q4), Web of Science (SSCI/SCIE), and JCR Impact Factor via ScholarBase's verified journal catalog.",
  },
  {
    icon: <CheckCircle2 className="h-5 w-5 text-emerald-600" />,
    title: "PRISMA 2020 & Blind Dual-Screening",
    desc: "Two-stage screening (Title/Abstract → Full-Text) with structured exclusion reasons, Cohen's κ inter-rater agreement, and immutable search audit logs.",
  },
  {
    icon: <Lock className="h-5 w-5 text-amber-600" />,
    title: "Zero-Liability Local PDF Parsing",
    desc: "Drop paywalled university PDFs directly in your browser—parsed 100% locally on your device so copyrighted files never touch our servers.",
  },
  {
    icon: <FileCheck2 className="h-5 w-5 text-purple-600" />,
    title: "Verbatim-Quote Grounded Matrix",
    desc: "Extract Methodology, Tools, Sample Size, Findings, and Research Gaps with deterministic verbatim-quote verification and one-click .xlsx / .bib / .ris exports.",
  },
  {
    icon: <GitBranch className="h-5 w-5 text-rose-600" />,
    title: "Backward & Forward Snowballing",
    desc: "Pull referenced works and citing papers on any record, auto-deduplicated against your review queue and badged with ABDC/Scopus tiers.",
  },
  {
    icon: <BookOpenCheck className="h-5 w-5 text-indigo-600" />,
    title: "100% Free + Unlimited BYOK",
    desc: "Start immediately with daily free server AI extractions or paste your own free Google AI Studio key for unlimited high-volume thesis chapters.",
  },
];

export default function LiteratureReviewLandingPage() {
  return (
    <main className="mx-auto w-full max-w-7xl space-y-8 px-3 py-6 sm:px-6 sm:py-10">
      {/* Hero */}
      <section className="relative overflow-hidden rounded-3xl border border-slate-200/80 bg-white/90 p-6 shadow-sm backdrop-blur-md sm:p-10 dark:border-slate-800 dark:bg-slate-900/85">
        <div className="max-w-3xl space-y-4">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-500/10 px-3 py-1 text-xs font-semibold text-sky-700 dark:text-sky-300">
            <Sparkles className="h-3.5 w-3.5" />
            ScholarSynth · Free PRISMA 2020 Workspace
          </span>
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-950 sm:text-5xl dark:text-white">
            Systematic Literature Reviews, Built for Publishable Rigor.
          </h1>
          <p className="text-sm leading-relaxed text-slate-600 sm:text-base dark:text-slate-300">
            Replace the fragmented stack of Google Scholar + Excel VLOOKUPs + Rayyan + Elicit in one free, reproducible workspace. Filter by <strong>ABDC</strong>, <strong>Scopus Q1</strong>, and <strong>WoS</strong>, screen blindly with co-authors, and export publication-ready PRISMA 2020 matrices.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              href="/synth"
              className="inline-flex items-center gap-2 rounded-2xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white shadow-sm hover:bg-slate-800 dark:bg-sky-600 dark:hover:bg-sky-500"
            >
              Launch ScholarSynth Workspace
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/journal-finder"
              className="inline-flex items-center gap-2 rounded-2xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            >
              Explore Journal Directory
            </Link>
          </div>
        </div>
      </section>

      {/* Instant Zero-Login Toolkit */}
      <FreeToolsSuite />

      {/* 6 Pillars */}
      <section className="space-y-4">
        <h2 className="text-xl font-bold text-slate-950 sm:text-2xl dark:text-white">
          Why Scholars Switch to ScholarSynth
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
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
    </main>
  );
}
