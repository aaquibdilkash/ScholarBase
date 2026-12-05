"use client";

import Link from "next/link";

import { useJournalFinderResults } from "./JournalFinderResultsContext";

export function JournalFinderTabs({ tab }: { tab?: string }) {
  const { results } = useJournalFinderResults();
  const isTrendingTab = tab === "trending";

  if (results !== null && !isTrendingTab) {
    return null;
  }

  return (
    <div className="mb-8 flex w-full flex-wrap gap-2 rounded-2xl border border-slate-200 bg-white/80 p-1.5 shadow-sm dark:border-slate-800 dark:bg-slate-950/80 sm:inline-flex sm:w-auto sm:gap-0">
      <Link
        prefetch={false}
        href="/journal-finder"
        aria-current={!isTrendingTab ? "page" : undefined}
        className={`rounded-xl px-6 py-2 font-semibold transition-all ${
          !isTrendingTab
            ? "bg-slate-950 text-white shadow-sm dark:bg-slate-100 dark:text-slate-950"
            : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
        }`}
      >
        All
      </Link>
      <Link
        prefetch={false}
        href="/journal-finder?tab=trending"
        aria-current={isTrendingTab ? "page" : undefined}
        className={`rounded-xl px-6 py-2 font-semibold transition-all ${
          isTrendingTab
            ? "bg-slate-950 text-white shadow-sm dark:bg-slate-100 dark:text-slate-950"
            : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
        }`}
      >
        Trending
      </Link>
    </div>
  );
}
