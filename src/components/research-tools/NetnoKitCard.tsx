import Link from "next/link";

export function NetnoKitCard() {
  return (
    <article className="sb-card sb-card-hover min-w-0 w-full p-5 sm:p-6 md:p-7">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/70 pb-4 dark:border-slate-800">
        <div className="min-w-0">
          <span className="inline-flex rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-sm font-semibold text-blue-800 dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-200">
            ScholarBase research tool
          </span>
        </div>
        <span className="shrink-0 text-sm font-semibold uppercase tracking-wide text-blue-700 dark:text-blue-300">
          Research tool
        </span>
      </div>

      <Link
        href="/research-tools/netnography-exporter"
        prefetch={false}
        className="block group"
      >
        <h2 className="mb-2 break-words text-xl font-semibold leading-tight text-slate-950 transition-colors group-hover:text-blue-700 dark:text-slate-50 dark:group-hover:text-blue-300">
          NetnoKit — Netnography Comment Exporter
        </h2>
        <p className="break-words text-base leading-7 text-slate-600 dark:text-slate-300">
          Export YouTube and Instagram comments as CSV or Excel with IRB-friendly
          anonymization.
        </p>
      </Link>

      <Link
        href="/research-tools/netnography-exporter"
        prefetch={false}
        className="sb-button-primary mt-6 w-full"
      >
        Open Tool
      </Link>
    </article>
  );
}
