"use client";

import ExcelJS from "exceljs";
import { serializeToBibtex, serializeToRis } from "@/lib/synth/parsers";
import type { Prisma2020Counts } from "@/lib/synth/types";
import { formatAbdcLabel } from "./JournalTierBadges";
import type { AbdcTier, Quartile, WosIndex } from "@prisma/client";

export function triggerBlobDownload(
  content: BlobPart,
  filename: string,
  mimeType: string,
) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Serializes an on-screen theme-aware SVG chart as a standalone publication-ready
 * SVG with a solid white background and crisp dark ink (for journal submission).
 */
export function exportPublicationSvg(
  svg: SVGSVGElement | null,
  filename: string,
) {
  if (!svg) return;
  const clone = svg.cloneNode(true) as SVGSVGElement;
  const vb = clone.getAttribute("viewBox");
  const bg = document.createElementNS("http://www.w3.org/2000/svg", "rect");
  if (vb) {
    const parts = vb.trim().split(/\s+/);
    bg.setAttribute("x", parts[0] ?? "0");
    bg.setAttribute("y", parts[1] ?? "0");
    bg.setAttribute("width", parts[2] ?? "100%");
    bg.setAttribute("height", parts[3] ?? "100%");
  } else {
    bg.setAttribute("width", "100%");
    bg.setAttribute("height", "100%");
  }
  bg.setAttribute("fill", "#ffffff");
  clone.insertBefore(bg, clone.firstChild);

  if (!clone.getAttribute("xmlns")) {
    clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  }
  clone.style.fontFamily =
    "ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";

  // Map data-export-fill / data-export-stroke attributes to publication ink.
  clone.querySelectorAll("[data-export-fill]").forEach((el) => {
    const ink = el.getAttribute("data-export-fill");
    if (ink) el.setAttribute("fill", ink);
    el.removeAttribute("class");
  });
  clone.querySelectorAll("[data-export-stroke]").forEach((el) => {
    const ink = el.getAttribute("data-export-stroke");
    if (ink) el.setAttribute("stroke", ink);
    if (!el.hasAttribute("data-export-fill")) el.removeAttribute("class");
  });

  const xml = new XMLSerializer().serializeToString(clone);
  triggerBlobDownload(xml, filename, "image/svg+xml;charset=utf-8");
}

export interface ExportablePaperRow {
  title: string;
  authors: string[];
  publicationYear: number | null;
  journalName: string | null;
  journalIssn: string | null;
  doi: string | null;
  abstract: string | null;
  landingUrl: string | null;
  abdcRanking?: AbdcTier | null;
  scopusQuartile?: Quartile | null;
  wosIndex?: WosIndex | null;
  jcrImpactFactor?: number | null;
  stage?: string;
  finalStatus?: string;
  exclusionReason?: string | null;
  fullTextSource?: string;
  qualityScore?: number | null;
  cells?: Record<string, { value: string; verbatimQuote: string | null; isQuoteVerified: boolean }>;
}

export function exportCitationsBibtex(
  items: ExportablePaperRow[],
  filename = "scholarsynth-references.bib",
) {
  const content = serializeToBibtex(
    items.map((item) => ({
      ...item,
      tags: [
        formatAbdcLabel(item.abdcRanking),
        item.scopusQuartile && item.scopusQuartile !== "NONE"
          ? `Scopus_${item.scopusQuartile}`
          : null,
        item.wosIndex && item.wosIndex !== "NONE" ? `WoS_${item.wosIndex}` : null,
      ].filter((v): v is string => Boolean(v)),
    })),
  );
  triggerBlobDownload(content, filename, "application/x-bibtex;charset=utf-8");
}

export function exportCitationsRis(
  items: ExportablePaperRow[],
  filename = "scholarsynth-references.ris",
) {
  const content = serializeToRis(
    items.map((item) => ({
      ...item,
      tags: [
        formatAbdcLabel(item.abdcRanking),
        item.scopusQuartile && item.scopusQuartile !== "NONE"
          ? `Scopus_${item.scopusQuartile}`
          : null,
        item.wosIndex && item.wosIndex !== "NONE" ? `WoS_${item.wosIndex}` : null,
      ].filter((v): v is string => Boolean(v)),
    })),
  );
  triggerBlobDownload(content, filename, "application/x-research-info-systems;charset=utf-8");
}

export async function exportTaggedTriageXlsx(
  items: ExportablePaperRow[],
  filename = "scholarsynth-journal-tiers.xlsx",
) {
  const wb = new ExcelJS.Workbook();
  const sheet = wb.addWorksheet("Tagged Records");
  sheet.columns = [
    { header: "Title", key: "title", width: 46 },
    { header: "Authors", key: "authors", width: 28 },
    { header: "Year", key: "year", width: 8 },
    { header: "Journal", key: "journal", width: 30 },
    { header: "ISSN", key: "issn", width: 12 },
    { header: "ABDC Tier", key: "abdc", width: 12 },
    { header: "Scopus", key: "scopus", width: 10 },
    { header: "WoS Index", key: "wos", width: 12 },
    { header: "JCR IF", key: "jcr", width: 10 },
    { header: "DOI", key: "doi", width: 26 },
  ];
  sheet.getRow(1).font = { bold: true };

  for (const item of items) {
    sheet.addRow({
      title: item.title,
      authors: item.authors.join("; "),
      year: item.publicationYear ?? "",
      journal: item.journalName ?? "",
      issn: item.journalIssn ?? "",
      abdc: formatAbdcLabel(item.abdcRanking) ?? "",
      scopus:
        item.scopusQuartile && item.scopusQuartile !== "NONE"
          ? item.scopusQuartile
          : "",
      wos: item.wosIndex && item.wosIndex !== "NONE" ? item.wosIndex : "",
      jcr: item.jcrImpactFactor ?? "",
      doi: item.doi ?? "",
    });
  }

  const buffer = await wb.xlsx.writeBuffer();
  triggerBlobDownload(
    buffer,
    filename,
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  );
}

export async function exportWorkspaceMatrixXlsx(params: {
  projectTitle: string;
  counts: Prisma2020Counts;
  searchLogs: Array<{
    sourceDatabase: string;
    queryString: string;
    totalHits: number;
    importedCount: number;
    duplicatesSkipped: number;
    executedAt: string | Date;
  }>;
  columns: Array<{ key: string; label: string }>;
  papers: ExportablePaperRow[];
}) {
  const wb = new ExcelJS.Workbook();

  // Sheet 1: PRISMA 2020 & Search Audit
  const auditSheet = wb.addWorksheet("PRISMA Audit");
  auditSheet.columns = [
    { header: "Metric / Field", key: "field", width: 34 },
    { header: "Value", key: "value", width: 64 },
  ];
  auditSheet.getRow(1).font = { bold: true };
  auditSheet.addRow({ field: "Review Title", value: params.projectTitle });
  auditSheet.addRow({ field: "Records Identified", value: params.counts.recordsIdentified });
  auditSheet.addRow({ field: "Duplicates Removed", value: params.counts.duplicatesRemoved });
  auditSheet.addRow({ field: "Title/Abstract Screened", value: params.counts.recordsScreened });
  auditSheet.addRow({ field: "Excluded (Title/Abstract)", value: params.counts.excludedTitleAbstract });
  auditSheet.addRow({ field: "Full-Text Assessed", value: params.counts.reportsAssessed });
  auditSheet.addRow({ field: "Excluded (Full-Text)", value: params.counts.excludedFullText });
  auditSheet.addRow({ field: "Studies Included", value: params.counts.studiesIncluded });
  if (params.counts.cohensKappa !== null) {
    auditSheet.addRow({
      field: "Inter-Rater Agreement (Cohen's κ)",
      value: `${params.counts.cohensKappa} (${params.counts.agreementPercent}% across ${params.counts.pairCount} pairs)`,
    });
  }
  auditSheet.addRow({ field: "", value: "" });
  auditSheet.addRow({ field: "Search Audit Log", value: "Database | Hits | Imported | Query" }).font = { bold: true };
  for (const log of params.searchLogs) {
    auditSheet.addRow({
      field: `${log.sourceDatabase} (${new Date(log.executedAt).toISOString().slice(0, 10)})`,
      value: `Hits: ${log.totalHits}, Imported: ${log.importedCount}, Dedup: ${log.duplicatesSkipped} | ${log.queryString}`,
    });
  }

  // Sheet 2: Literature Matrix (Included + Extracted studies)
  const matrixSheet = wb.addWorksheet("Literature Matrix");
  const matrixCols: Partial<ExcelJS.Column>[] = [
    { header: "Authors", key: "authors", width: 24 },
    { header: "Year", key: "year", width: 8 },
    { header: "Title", key: "title", width: 42 },
    { header: "Journal", key: "journal", width: 28 },
    { header: "ABDC / Scopus / WoS", key: "tier", width: 22 },
    { header: "Source Basis", key: "sourceBasis", width: 18 },
    { header: "Quality (1-5)", key: "quality", width: 12 },
  ];
  for (const col of params.columns) {
    matrixCols.push({ header: col.label, key: `col_${col.key}`, width: 32 });
    matrixCols.push({
      header: `${col.label} (Verbatim Quote)`,
      key: `quote_${col.key}`,
      width: 36,
    });
  }
  matrixSheet.columns = matrixCols;
  matrixSheet.getRow(1).font = { bold: true };

  const matrixRows = params.papers.filter(
    (p) => p.finalStatus === "INCLUDED" || (p.cells && Object.keys(p.cells).length > 0),
  );
  for (const p of matrixRows) {
    const tier = [
      formatAbdcLabel(p.abdcRanking),
      p.scopusQuartile && p.scopusQuartile !== "NONE" ? `Scopus ${p.scopusQuartile}` : null,
      p.wosIndex && p.wosIndex !== "NONE" ? `WoS ${p.wosIndex}` : null,
    ]
      .filter(Boolean)
      .join(" · ");

    const row: Record<string, string | number> = {
      authors: p.authors.slice(0, 3).join(", ") + (p.authors.length > 3 ? " et al." : ""),
      year: p.publicationYear ?? "",
      title: p.title,
      journal: p.journalName ?? "",
      tier,
      sourceBasis: p.fullTextSource ?? "",
      quality: p.qualityScore ?? "",
    };

    for (const col of params.columns) {
      const cell = p.cells?.[col.key];
      row[`col_${col.key}`] = cell?.value ?? "";
      row[`quote_${col.key}`] = cell?.verbatimQuote
        ? `${cell.isQuoteVerified ? "[Verified] " : "[Unverified] "}"${cell.verbatimQuote}"`
        : "";
    }
    matrixSheet.addRow(row);
  }

  // Sheet 3: Complete Screening Log
  const screenSheet = wb.addWorksheet("Screening Log");
  screenSheet.columns = [
    { header: "Title", key: "title", width: 44 },
    { header: "Year", key: "year", width: 8 },
    { header: "Journal", key: "journal", width: 28 },
    { header: "DOI", key: "doi", width: 24 },
    { header: "Stage", key: "stage", width: 16 },
    { header: "Decision", key: "status", width: 14 },
    { header: "Exclusion Reason", key: "reason", width: 28 },
  ];
  screenSheet.getRow(1).font = { bold: true };
  for (const p of params.papers) {
    screenSheet.addRow({
      title: p.title,
      year: p.publicationYear ?? "",
      journal: p.journalName ?? "",
      doi: p.doi ?? "",
      stage: p.stage ?? "",
      status: p.finalStatus ?? "",
      reason: p.exclusionReason ?? "",
    });
  }

  const buffer = await wb.xlsx.writeBuffer();
  const safeName = params.projectTitle
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "scholarsynth-review";
  triggerBlobDownload(
    buffer,
    `${safeName}-matrix.xlsx`,
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  );
}
