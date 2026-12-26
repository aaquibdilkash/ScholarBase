import type { Metadata } from "next";
import Link from "next/link";

import prisma from "@/lib/db";
import { buildMetadata } from "@/lib/seo";
import CreateOrEditPageShell from "@/components/layout/CreateOrEditPageShell";

export const metadata: Metadata = buildMetadata({
  title: "Compare Journals",
  description:
    "Compare up to five journals side by side across Scopus, Web of Science, JCR, SJR, ABDC, open access, APCs, waivers, and community ratings.",
  path: "/journal-finder/compare",
  section: "Journal Finder",
});

const MAX_COMPARE_IDS = 5;

export default async function CompareJournalsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const rawIds = typeof params.ids === "string" ? params.ids : "";
  const ids = [
    ...new Set(
      rawIds
        .split(",")
        .map((id) => id.trim())
        .filter((id) => id.length > 0 && id.length <= 64),
    ),
  ].slice(0, MAX_COMPARE_IDS);

  const journals =
    ids.length > 0
      ? await prisma.journal.findMany({
          where: { id: { in: ids }, isDeleted: false },
          select: {
            id: true,
            title: true,
            publisher: true,
            issn: true,
            printIssn: true,
            electronicIssn: true,
            scopusIndexStatus: true,
            scopusDataVersion: true,
            wosIndex: true,
            jcrImpactFactor: true,
            jcrQuartile: true,
            jcrYear: true,
            sjrScore: true,
            sjrQuartile: true,
            sjrYear: true,
            citeScore: true,
            scimagoHIndex: true,
            abdcRanking: true,
            abdcYear: true,
            openAccess: true,
            openAlexDoajListed: true,
            doajHasApc: true,
            doajApcAmount: true,
            doajHasWaiverPolicy: true,
            doajReviewProcess: true,
            doajAverageWeeksToPublication: true,
            reviewCount: true,
            ratingSum: true,
          },
        })
      : [];

  const byId = new Map(journals.map((j) => [j.id, j]));
  const ordered = ids
    .map((id) => byId.get(id))
    .filter((j): j is NonNullable<typeof j> => j != null);

  const rows: { label: string; render: (j: (typeof ordered)[number]) => string }[] = [
    { label: "Publisher", render: (j) => j.publisher ?? "—" },
    {
      label: "ISSN",
      render: (j) => j.issn ?? j.printIssn ?? j.electronicIssn ?? "—",
    },
    {
      label: "Scopus",
      render: (j) =>
        j.scopusIndexStatus === "VERIFIED"
          ? `Active${j.scopusDataVersion ? ` (${j.scopusDataVersion})` : ""}`
          : j.scopusIndexStatus === "STALE"
            ? `Discontinued${j.scopusDataVersion ? ` (${j.scopusDataVersion})` : ""}`
            : "—",
    },
    {
      label: "Web of Science",
      render: (j) => (j.wosIndex !== "NONE" ? j.wosIndex : "—"),
    },
    {
      label: "JCR Impact Factor",
      render: (j) =>
        j.jcrImpactFactor != null
          ? `${j.jcrImpactFactor}${j.jcrYear ? ` (${j.jcrYear})` : ""}`
          : "—",
    },
    {
      label: "JCR Quartile",
      render: (j) => (j.jcrQuartile !== "NONE" ? j.jcrQuartile : "—"),
    },
    {
      label: "SJR Score / Quartile",
      render: (j) =>
        [
          j.sjrScore != null ? String(j.sjrScore) : null,
          j.sjrQuartile !== "NONE" ? j.sjrQuartile : null,
        ]
          .filter(Boolean)
          .join(" · ") || "—",
    },
    {
      label: "CiteScore",
      render: (j) => (j.citeScore != null ? String(j.citeScore) : "—"),
    },
    {
      label: "H-Index",
      render: (j) => (j.scimagoHIndex != null ? String(j.scimagoHIndex) : "—"),
    },
    {
      label: "ABDC",
      render: (j) =>
        j.abdcRanking !== "NONE"
          ? `${j.abdcRanking.replace("_STAR", "*")}${j.abdcYear ? ` (${j.abdcYear})` : ""}`
          : "—",
    },
    {
      label: "Open Access",
      render: (j) =>
        [
          j.openAccess !== "UNKNOWN" ? j.openAccess : null,
          j.openAlexDoajListed ? "DOAJ" : null,
        ]
          .filter(Boolean)
          .join(" · ") || "—",
    },
    {
      label: "APC",
      render: (j) =>
        j.doajHasApc === false
          ? "No APC"
          : j.doajHasApc === true
            ? j.doajApcAmount ?? "APC applies"
            : "—",
    },
    {
      label: "Waiver Policy",
      render: (j) =>
        j.doajHasWaiverPolicy === true
          ? "Available"
          : j.doajHasWaiverPolicy === false
            ? "None reported"
            : "—",
    },
    {
      label: "Review Model",
      render: (j) => j.doajReviewProcess ?? "—",
    },
    {
      label: "Weeks to Publish",
      render: (j) =>
        j.doajAverageWeeksToPublication != null
          ? `${j.doajAverageWeeksToPublication} weeks`
          : "—",
    },
    {
      label: "Community Rating",
      render: (j) =>
        j.reviewCount > 0
          ? `${(j.ratingSum / j.reviewCount).toFixed(1)} / 5 (${j.reviewCount})`
          : "No reviews",
    },
  ];

  return (
    <CreateOrEditPageShell
      title="Compare Journals"
      description="Side-by-side comparison across indexing, metrics, open access, APCs, waivers, turnaround time, and community reviews."
      backHref="/journal-finder/shortlists"
      backLabel="Back to Shortlists"
    >
      {ordered.length === 0 ? (
        <div className="sb-card space-y-3 p-6 text-center">
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Select 2–{MAX_COMPARE_IDS} journals from your Shortlists to compare them here.
          </p>
          <Link
            href="/journal-finder/shortlists"
            prefetch={false}
            className="sb-button-primary inline-flex px-5 py-2.5 text-sm"
          >
            Go to Shortlists
          </Link>
        </div>
      ) : (
        <>
          {/* Mobile stacked cards */}
          <div className="space-y-4 sm:hidden">
            {ordered.map((j) => (
              <div key={j.id} className="sb-card space-y-3 p-4">
                <Link
                  href={`/journal-finder/${j.id}`}
                  prefetch={false}
                  className="text-base font-semibold text-blue-700 hover:underline dark:text-blue-300"
                >
                  {j.title}
                </Link>
                <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                  {rows.map((row) => (
                    <div key={row.label}>
                      <dt className="font-medium text-slate-500">{row.label}</dt>
                      <dd className="text-slate-900 dark:text-slate-100">{row.render(j)}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            ))}
          </div>

          {/* Desktop comparison matrix */}
          <div className="sb-card hidden overflow-x-auto p-0 sm:block">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50/80 dark:border-slate-800 dark:bg-slate-900/60">
                <tr>
                  <th className="min-w-36 px-4 py-3 font-semibold text-slate-600 dark:text-slate-300">
                    Metric
                  </th>
                  {ordered.map((j) => (
                    <th key={j.id} className="min-w-44 px-4 py-3 font-semibold">
                      <Link
                        href={`/journal-finder/${j.id}`}
                        prefetch={false}
                        className="text-blue-700 hover:underline dark:text-blue-300"
                      >
                        {j.title}
                      </Link>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800">
                {rows.map((row) => (
                  <tr key={row.label}>
                    <th className="px-4 py-2.5 font-medium text-slate-600 dark:text-slate-400">
                      {row.label}
                    </th>
                    {ordered.map((j) => (
                      <td
                        key={j.id}
                        className="px-4 py-2.5 text-slate-900 dark:text-slate-100"
                      >
                        {row.render(j)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </CreateOrEditPageShell>
  );
}
