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
    <nav
      aria-label="Journal Finder sections"
      className="mb-8 flex w-full items-center gap-1 overflow-x-auto rounded-2xl border border-slate-200 bg-white/80 p-1.5 shadow-sm [scrollbar-width:none] [&::-webkit-scrollbar]:hidden dark:border-slate-800 dark:bg-slate-950/80 sm:inline-flex sm:w-auto"
    >
      <Link
        prefetch={false}
        href="/journal-finder"
        aria-current={!isTrendingTab ? "page" : undefined}
        className={`shrink-0 rounded-xl px-5 py-2 text-sm font-semibold transition-all ${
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
        className={`shrink-0 rounded-xl px-5 py-2 text-sm font-semibold transition-all ${
          isTrendingTab
            ? "bg-slate-950 text-white shadow-sm dark:bg-slate-100 dark:text-slate-950"
            : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
        }`}
      >
        Trending
      </Link>
      <Link
        prefetch={false}
        href="/journal-finder/shortlists"
        className="shrink-0 rounded-xl px-5 py-2 text-sm font-semibold text-slate-500 transition-all hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
      >
        Shortlists
      </Link>
      <Link
        prefetch={false}
        href="/journal-finder/watchlist"
        className="shrink-0 rounded-xl px-5 py-2 text-sm font-semibold text-slate-500 transition-all hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
      >
        Watchlist
      </Link>
      <Link
        prefetch={false}
        href="/journal-finder/mapper"
        className="shrink-0 rounded-xl px-5 py-2 text-sm font-semibold text-slate-500 transition-all hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
      >
        Rank Mapper
      </Link>
    </nav>
  );
}
