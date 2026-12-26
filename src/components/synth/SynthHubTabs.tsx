import Link from "next/link";

export type SynthHubTab = "workspaces" | "query" | "tagger" | "about";

/**
 * Clean pill tab bar mirroring `JournalFinderTabs` so `/synth` surfaces every
 * core capability directly at top level with zero buried sub-tabs.
 */
export function SynthHubTabs({ activeTab }: { activeTab: SynthHubTab }) {
  const itemClass = (active: boolean) =>
    `shrink-0 rounded-xl px-5 py-2 text-sm font-semibold transition-all ${
      active
        ? "bg-slate-950 text-white shadow-sm dark:bg-slate-100 dark:text-slate-950"
        : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
    }`;

  return (
    <nav
      aria-label="Scholar Synth sections"
      className="mb-8 flex w-full items-center gap-1 overflow-x-auto rounded-2xl border border-slate-200 bg-white/80 p-1.5 shadow-sm [scrollbar-width:none] [&::-webkit-scrollbar]:hidden dark:border-slate-800 dark:bg-slate-950/80 sm:inline-flex sm:w-auto"
    >
      <Link
        prefetch={false}
        href="/synth"
        aria-current={activeTab === "workspaces" ? "page" : undefined}
        className={itemClass(activeTab === "workspaces")}
      >
        Workspaces
      </Link>
      <Link
        prefetch={false}
        href="/synth?tab=query"
        aria-current={activeTab === "query" ? "page" : undefined}
        className={itemClass(activeTab === "query")}
      >
        Query Builder
      </Link>
      <Link
        prefetch={false}
        href="/synth?tab=tagger"
        aria-current={activeTab === "tagger" ? "page" : undefined}
        className={itemClass(activeTab === "tagger")}
      >
        RIS Tier Tagger
      </Link>
      <Link
        prefetch={false}
        href="/synth/papers"
        className={itemClass(false)}
      >
        Paper Directory
      </Link>
      <Link
        prefetch={false}
        href="/synth?tab=about"
        aria-current={activeTab === "about" ? "page" : undefined}
        className={itemClass(activeTab === "about")}
      >
        About
      </Link>
    </nav>
  );
}
