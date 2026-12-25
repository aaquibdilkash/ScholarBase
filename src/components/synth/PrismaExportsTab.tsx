"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, Award, Download, ExternalLink, FileSpreadsheet, FileText, Loader2 } from "lucide-react";
import { mintPrismaZenodoDoiAction } from "@/app/actions/synth";
import { SafeExternalLink } from "@/components/ui/SafeExternalLink";
import { useToast } from "@/components/ui/Toast";
import { escapeHtml } from "@/lib/html";
import { buildPrismaMethodsParagraph } from "@/lib/synth/prisma";
import type { Prisma2020Counts } from "@/lib/synth/types";
import { PrismaDiagram } from "./PrismaDiagram";
import {
  exportCitationsBibtex,
  exportCitationsRis,
  exportWorkspaceMatrixXlsx,
  triggerBlobDownload,
  type ExportablePaperRow,
} from "./clientExports";
import type { WorkspaceProjectDTO } from "./workspaceTypes";

export function PrismaExportsTab({
  project,
  counts,
  isOwner = false,
}: {
  project: WorkspaceProjectDTO;
  counts: Prisma2020Counts;
  isOwner?: boolean;
}) {
  const { toast } = useToast();
  const [mintingDoi, setMintingDoi] = useState(false);
  const [mintedDoi, setMintedDoi] = useState<{ doi: string; recordUrl: string } | null>(
    project.zenodoDoi && project.zenodoRecordUrl
      ? { doi: project.zenodoDoi, recordUrl: project.zenodoRecordUrl }
      : null,
  );

  const handleMintZenodoDoi = async () => {
    setMintingDoi(true);
    try {
      const res = await mintPrismaZenodoDoiAction(project.id);
      if (!res.success) {
        toast(res.error, "error");
        return;
      }
      setMintedDoi(res.data);
      toast(`Minted Zenodo DOI: ${res.data.doi}`, "success");
    } finally {
      setMintingDoi(false);
    }
  };
  const exportablePapers: ExportablePaperRow[] = useMemo(() => {
    const colKeyById = new Map(project.columns.map((c) => [c.id, c.key]));
    return project.papers.map((p) => {
      const cellsMap: Record<
        string,
        { value: string; verbatimQuote: string | null; isQuoteVerified: boolean }
      > = {};
      for (const cell of p.cells) {
        const key = colKeyById.get(cell.columnId);
        if (key) {
          cellsMap[key] = {
            value: cell.value,
            verbatimQuote: cell.verbatimQuote,
            isQuoteVerified: cell.isQuoteVerified,
          };
        }
      }
      return {
        title: p.work.title,
        authors: Array.isArray(p.work.authorsJson)
          ? (p.work.authorsJson as string[])
          : [],
        publicationYear: p.work.publicationYear,
        journalName: p.work.journalName,
        journalIssn: p.work.journalIssn,
        doi: p.work.doi,
        abstract: p.work.abstract,
        landingUrl: p.work.landingUrl,
        abdcRanking: p.work.abdcSnapshot,
        scopusQuartile: p.work.scopusSnapshot,
        wosIndex: p.work.wosSnapshot,
        jcrImpactFactor: p.work.jcrIfSnapshot,
        stage: p.stage,
        finalStatus: p.finalStatus,
        exclusionReason: p.exclusionReason,
        fullTextSource: p.fullTextSource,
        qualityScore: p.qualityScore,
        cells: cellsMap,
      };
    });
  }, [project]);

  const includedOnly = useMemo(
    () => exportablePapers.filter((p) => p.finalStatus === "INCLUDED"),
    [exportablePapers],
  );

  // Chapter 2 Descriptive Analytics (Publications by Year + Journal Quality)
  const yearBuckets = useMemo(() => {
    const map = new Map<number, number>();
    for (const p of includedOnly) {
      if (p.publicationYear) {
        map.set(p.publicationYear, (map.get(p.publicationYear) ?? 0) + 1);
      }
    }
    return Array.from(map.entries()).sort((a, b) => a[0] - b[0]);
  }, [includedOnly]);

  const maxYearCount = Math.max(1, ...yearBuckets.map(([, c]) => c));

  const tierStats = useMemo(() => {
    let abdcTop = 0;
    let scopusQ1 = 0;
    let wos = 0;
    for (const p of includedOnly) {
      if (p.abdcRanking === "A_STAR" || p.abdcRanking === "A") abdcTop++;
      if (p.scopusQuartile === "Q1") scopusQ1++;
      if (p.wosIndex && p.wosIndex !== "NONE") wos++;
    }
    return { abdcTop, scopusQ1, wos };
  }, [includedOnly]);

  const openQueueCounts = useMemo(() => {
    let pending = 0;
    let maybe = 0;
    let conflict = 0;
    for (const p of project.papers) {
      if (p.finalStatus === "PENDING") pending++;
      else if (p.finalStatus === "MAYBE") maybe++;
      else if (p.finalStatus === "CONFLICT") conflict++;
    }
    return { pending, maybe, conflict };
  }, [project.papers]);

  const hasOpenScreening =
    openQueueCounts.pending + openQueueCounts.maybe + openQueueCounts.conflict > 0;

  const exportCsvMatrix = () => {
    const header = [
      "Title",
      "Authors",
      "Year",
      "Journal",
      "DOI",
      "Stage",
      "Status",
      "Exclusion Reason",
      ...project.columns.map((c) => c.label),
    ];
    const rows = exportablePapers.map((p) =>
      [
        p.title,
        p.authors.join("; "),
        p.publicationYear ?? "",
        p.journalName ?? "",
        p.doi ?? "",
        p.stage,
        p.finalStatus,
        p.exclusionReason ?? "",
        ...project.columns.map((c) => p.cells?.[c.key]?.value ?? ""),
      ]
        .map((val) => `"${String(val).replace(/"/g, '""')}"`)
        .join(","),
    );
    triggerBlobDownload(
      [header.map((h) => `"${h.replace(/"/g, '""')}"`).join(","), ...rows].join("\n"),
      "scholarsynth-matrix.csv",
      "text/csv;charset=utf-8",
    );
  };

  const exportWordManuscript = () => {
    const methods = buildPrismaMethodsParagraph({
      projectTitle: project.title,
      counts,
      searchLogs: project.searchLogs,
    });
    const tableHeaders = ["Study", "Year", "Journal", ...project.columns.map((c) => c.label)]
      .map((h) => `<th style="border:1px solid #cbd5e1;padding:6px;background:#f1f5f9;">${escapeHtml(h)}</th>`)
      .join("");
    const tableRows = (includedOnly.length > 0 ? includedOnly : exportablePapers)
      .map(
        (p) =>
          `<tr>${[
            p.title,
            String(p.publicationYear ?? "n.d."),
            p.journalName ?? "—",
            ...project.columns.map((c) => p.cells?.[c.key]?.value ?? "—"),
          ]
            .map((cell) => `<td style="border:1px solid #cbd5e1;padding:6px;vertical-align:top;">${escapeHtml(cell)}</td>`)
            .join("")}</tr>`,
      )
      .join("");
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${escapeHtml(project.title)}</title></head><body style="font-family:Georgia,serif;line-height:1.5;"><h1>${escapeHtml(project.title)}</h1><h2>Methods (PRISMA 2020 Draft)</h2><p>${escapeHtml(methods)}</p><h2>Characteristics of Included Studies (n = ${includedOnly.length})</h2><table style="border-collapse:collapse;width:100%;font-size:11pt;"><thead><tr>${tableHeaders}</tr></thead><tbody>${tableRows}</tbody></table></body></html>`;
    triggerBlobDownload(html, "scholarsynth-manuscript-pack.doc", "application/msword;charset=utf-8");
  };

  const exportAuditJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      project: {
        id: project.id,
        title: project.title,
        framework: project.framework,
        researchQuestion: project.researchQuestion,
        inclusionCriteria: project.inclusionCriteria,
        exclusionCriteria: project.exclusionCriteria,
      },
      prismaCounts: counts,
      searchLogs: project.searchLogs,
      screeningDecisions: project.papers.flatMap((p) =>
        p.decisions.map((d) => ({
          paperTitle: p.work.title,
          doi: p.work.doi,
          stage: d.stage,
          decision: d.decision,
          reasonTag: d.reasonTag,
          notes: d.notes,
          decidedAt: d.decidedAt,
        })),
      ),
    };
    triggerBlobDownload(
      JSON.stringify(payload, null, 2),
      "scholarsynth-audit-trail.json",
      "application/json;charset=utf-8",
    );
  };

  return (
    <div className="space-y-6">
      {/* Export Actions Card */}
      <div className="flex flex-col gap-3 rounded-3xl border border-slate-200/80 bg-white/90 p-5 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-900/85">
        <div>
          <h2 className="text-base font-bold text-slate-950 dark:text-white">
            Academic Exports (100% Client-Side)
          </h2>
          <p className="text-xs text-slate-500 sm:text-sm">
            Export Excel/CSV matrices, Word manuscript packs, Zotero/Mendeley{" "}
            <code>.ris</code>/<code>.bib</code> libraries, PRISMA 2020 figures, and full JSON audit logs.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() =>
              exportWorkspaceMatrixXlsx({
                projectTitle: project.title,
                counts,
                searchLogs: project.searchLogs,
                columns: project.columns.map((c) => ({ key: c.key, label: c.label })),
                papers: exportablePapers,
              })
            }
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 sm:text-sm"
          >
            <FileSpreadsheet className="h-4 w-4" />
            Export Matrix (.xlsx)
          </button>
          <button
            type="button"
            onClick={exportCsvMatrix}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:hover:bg-slate-800 sm:text-sm"
          >
            <Download className="h-4 w-4" />
            CSV
          </button>
          <button
            type="button"
            onClick={exportWordManuscript}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:hover:bg-slate-800 sm:text-sm"
          >
            <FileText className="h-4 w-4" />
            Word (.doc)
          </button>
          <button
            type="button"
            onClick={() =>
              exportCitationsBibtex(
                includedOnly.length > 0 ? includedOnly : exportablePapers,
              )
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:hover:bg-slate-800 sm:text-sm"
          >
            <Download className="h-4 w-4" />
            BibTeX (.bib)
          </button>
          <button
            type="button"
            onClick={() =>
              exportCitationsRis(
                includedOnly.length > 0 ? includedOnly : exportablePapers,
              )
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:hover:bg-slate-800 sm:text-sm"
          >
            <Download className="h-4 w-4" />
            RIS (.ris)
          </button>
          <button
            type="button"
            onClick={exportAuditJson}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:hover:bg-slate-800 sm:text-sm"
          >
            <Download className="h-4 w-4" />
            Audit JSON
          </button>
        </div>
      </div>

      {/* PRISMA Diagram */}
      <div className="space-y-4 rounded-3xl border border-slate-200/80 bg-white/90 p-5 dark:border-slate-800 dark:bg-slate-900/85">
        {hasOpenScreening && (
          <div className="flex items-start gap-2.5 rounded-2xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-xs text-amber-900 dark:text-amber-200 sm:text-sm">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <span>
              Screening is still in progress (
              {[
                openQueueCounts.pending > 0 ? `${openQueueCounts.pending} awaiting decision` : null,
                openQueueCounts.maybe > 0 ? `${openQueueCounts.maybe} marked Maybe` : null,
                openQueueCounts.conflict > 0 ? `${openQueueCounts.conflict} conflicts` : null,
              ]
                .filter(Boolean)
                .join(", ")}
              ). PRISMA totals are provisional until every open record is Included or Excluded.
            </span>
          </div>
        )}
        <PrismaDiagram
          projectTitle={project.title}
          counts={counts}
          searchLogs={project.searchLogs}
        />
      </div>

      {/* Chapter-2 Descriptive Bibliometrics */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-3xl border border-slate-200/80 bg-white/90 p-5 dark:border-slate-800 dark:bg-slate-900/85">
          <h3 className="text-sm font-bold text-slate-950 dark:text-white">
            Included Studies by Publication Year ({includedOnly.length})
          </h3>
          {yearBuckets.length === 0 ? (
            <p className="mt-4 text-xs text-slate-500 sm:text-sm">
              Include studies with publication years to render the trend chart.
            </p>
          ) : (
            <div className="mt-4 flex h-44 items-end gap-2 overflow-x-auto pb-2">
              {yearBuckets.map(([year, count]) => (
                <div key={year} className="flex min-w-8.5 flex-1 flex-col items-center gap-1">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-300 sm:text-sm">
                    {count}
                  </span>
                  <div
                    className="w-full max-w-9 rounded-t-lg bg-sky-500/80 transition-all"
                    style={{ height: `${Math.max(12, Math.round((count / maxYearCount) * 120))}px` }}
                  />
                  <span className="text-xs font-medium text-slate-500 sm:text-sm">{year}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-3xl border border-slate-200/80 bg-white/90 p-5 dark:border-slate-800 dark:bg-slate-900/85">
          <h3 className="text-sm font-bold text-slate-950 dark:text-white">
            Journal Quality Breakdown (Included Corpus)
          </h3>
          <div className="mt-4 grid grid-cols-3 gap-3">
            <div className="rounded-2xl bg-amber-500/10 p-3.5 text-center">
              <div className="text-2xl font-bold text-amber-700 dark:text-amber-300">
                {tierStats.abdcTop}
              </div>
              <div className="mt-1 text-xs font-semibold text-amber-800/80 dark:text-amber-200/80 sm:text-sm">
                ABDC A* / A
              </div>
            </div>
            <div className="rounded-2xl bg-emerald-500/10 p-3.5 text-center">
              <div className="text-2xl font-bold text-emerald-700 dark:text-emerald-300">
                {tierStats.scopusQ1}
              </div>
              <div className="mt-1 text-xs font-semibold text-emerald-800/80 dark:text-emerald-200/80 sm:text-sm">
                Scopus Q1
              </div>
            </div>
            <div className="rounded-2xl bg-purple-500/10 p-3.5 text-center">
              <div className="text-2xl font-bold text-purple-700 dark:text-purple-300">
                {tierStats.wos}
              </div>
              <div className="mt-1 text-xs font-semibold text-purple-800/80 dark:text-purple-200/80 sm:text-sm">
                WoS Indexed
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* One-Click Open Science Zenodo DOI Minting */}
      <div className="flex flex-col gap-3 rounded-3xl border border-emerald-500/30 bg-emerald-500/5 p-5 sm:flex-row sm:items-center sm:justify-between dark:bg-emerald-950/20">
        <div className="space-y-1">
          <h3 className="flex items-center gap-2 text-sm font-bold text-emerald-900 dark:text-emerald-200">
            <Award className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            Open Science Audit Archive (Zenodo DOI)
          </h3>
          <p className="text-xs text-emerald-800/85 dark:text-emerald-300/85 sm:text-sm">
            Archive your protocol, PRISMA-S queries, screening decisions, Risk of Bias appraisal, meta-analysis inputs, and extraction matrix with a citable DOI for your journal submission.
          </p>
          {mintedDoi && (
            <SafeExternalLink
              url={mintedDoi.recordUrl}
              className="mt-1 inline-flex items-center gap-1 font-mono text-xs font-bold text-emerald-700 underline dark:text-emerald-300"
            >
              doi.org/{mintedDoi.doi} <ExternalLink className="h-3 w-3" />
            </SafeExternalLink>
          )}
        </div>
        {!mintedDoi && isOwner && (
          <button
            type="button"
            disabled={mintingDoi}
            onClick={() => void handleMintZenodoDoi()}
            className="inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50 sm:text-sm"
          >
            {mintingDoi ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Minting DOI…
              </>
            ) : (
              <>
                <Award className="h-3.5 w-3.5" />
                Mint Zenodo DOI
              </>
            )}
          </button>
        )}
      </div>
    </div>
  );
}
