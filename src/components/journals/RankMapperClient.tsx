"use client";

import { useState, type ChangeEvent, type FormEvent } from "react";
import Link from "next/link";
import { Download, Upload } from "lucide-react";

import {
  batchMapJournals,
  type MappedJournalEntry,
} from "@/app/actions/journalMapper";
import { buildCsv, downloadCsv, MAX_MAPPER_ENTRIES } from "@/lib/journal-export";

function extractEntries(rawText: string): string[] {
  const issnMatches = rawText.match(/\b\d{4}-?\d{3}[\dXx]\b/g) ?? [];
  const lines = rawText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length >= 3 && !line.startsWith("@") && !line.startsWith("%"));

  const bibTitles: string[] = [];
  for (const match of rawText.matchAll(/\bjournal\s*=\s*[{"]([^}"]+)[}"]/gi)) {
    const title = match[1]?.trim();
    if (title) bibTitles.push(title);
  }
  for (const match of rawText.matchAll(/^(?:JO|JF|T2)\s*-\s*(.+)$/gm)) {
    const title = match[1]?.trim();
    if (title) bibTitles.push(title);
  }

  const combined =
    bibTitles.length > 0 || issnMatches.length > 0 && rawText.includes("@")
      ? [...issnMatches, ...bibTitles]
      : lines;

  return [...new Set(combined)].slice(0, MAX_MAPPER_ENTRIES);
}

export function RankMapperClient() {
  const [input, setInput] = useState("");
  const [rows, setRows] = useState<MappedJournalEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const handleFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.size > 1_000_000) {
      setError("Please upload a file smaller than 1 MB.");
      return;
    }
    const text = await file.text();
    const extracted = extractEntries(text);
    setInput(extracted.join("\n"));
    setError(null);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const entries = extractEntries(input);
    if (entries.length === 0) {
      setError("Paste at least one ISSN or journal title.");
      return;
    }
    setError(null);
    setIsLoading(true);
    try {
      const response = await batchMapJournals(entries);
      if (!response.success || !response.rows) {
        setError(response.error || "Could not map journals right now.");
        return;
      }
      setRows(response.rows);
    } catch {
      setError("Could not reach the server. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleExport = () => {
    if (!rows) return;
    const csv = buildCsv(
      [
        "Input",
        "Matched",
        "Title",
        "ISSN",
        "Scopus",
        "WoS",
        "JCR IF",
        "JCR Quartile",
        "SJR Score",
        "SJR Quartile",
        "ABDC",
        "Open Access",
        "DOAJ",
        "APC",
        "Waiver",
      ],
      rows.map((r) => [
        r.input,
        r.matched ? "Yes" : "No",
        r.title ?? "",
        r.issn ?? "",
        r.scopusIndexStatus ?? "",
        r.wosIndex ?? "",
        r.jcrImpactFactor ?? "",
        r.jcrQuartile && r.jcrQuartile !== "NONE" ? r.jcrQuartile : "",
        r.sjrScore ?? "",
        r.sjrQuartile && r.sjrQuartile !== "NONE" ? r.sjrQuartile : "",
        r.abdcRanking && r.abdcRanking !== "NONE"
          ? `${r.abdcRanking.replace("_STAR", "*")}${r.abdcYear ? ` (${r.abdcYear})` : ""}`
          : "",
        r.openAccess ?? "",
        r.openAlexDoajListed ? "Yes" : "",
        r.doajHasApc === false ? "No APC" : r.doajApcAmount ?? "",
        r.doajHasWaiverPolicy ? "Yes" : "",
      ]),
    );
    downloadCsv("scholarbase-rank-map.csv", csv);
  };

  return (
    <div className="space-y-6">
      <form onSubmit={handleSubmit} className="sb-card space-y-4 p-4 sm:p-6">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <label
            htmlFor="journal-mapper-input"
            className="font-semibold text-slate-900 dark:text-slate-100"
          >
            Paste ISSNs or journal titles (one per line, up to {MAX_MAPPER_ENTRIES})
          </label>
          <label className="sb-button-soft inline-flex cursor-pointer items-center gap-1.5 px-3 py-1.5 text-xs">
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            Upload .bib / .ris / .txt
            <input
              type="file"
              accept=".bib,.ris,.txt,.csv"
              onChange={handleFile}
              className="sr-only"
            />
          </label>
        </div>

        <textarea
          id="journal-mapper-input"
          value={input}
          onChange={(event) => setInput(event.target.value)}
          rows={7}
          placeholder={"0304-405X\nBMJ Open\nJournal of Power Sources"}
          className="w-full resize-y rounded-xl border border-slate-300 bg-white p-3 font-mono text-xs leading-6 text-slate-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-200 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-blue-400 dark:focus:ring-blue-900"
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Supports raw ISSNs, exact titles, BibTeX (`journal=...`), and RIS (`JO - ...`).
          </span>
          <button
            type="submit"
            disabled={isLoading || input.trim().length === 0}
            className="sb-button-primary px-5 py-2.5 text-sm disabled:opacity-50"
          >
            {isLoading ? "Mapping…" : "Map rankings"}
          </button>
        </div>
      </form>

      {error && (
        <p
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200"
        >
          {error}
        </p>
      )}

      {rows !== null && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Matched {rows.filter((r) => r.matched).length} of {rows.length} entries.
            </p>
            <button
              type="button"
              onClick={handleExport}
              className="sb-button-soft inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              Export CSV
            </button>
          </div>

          {/* Mobile stacked cards */}
          <div className="space-y-3 sm:hidden">
            {rows.map((row, idx) => (
              <div key={`${row.input}-${idx}`} className="sb-card space-y-2 p-4">
                <p className="font-semibold text-slate-950 dark:text-slate-50">
                  {row.matched && row.id ? (
                    <Link href={`/journal-finder/${row.id}`} prefetch={false} className="hover:underline">
                      {row.title}
                    </Link>
                  ) : (
                    row.input
                  )}
                </p>
                {row.matched ? (
                  <dl className="grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <dt className="text-slate-500">ISSN</dt>
                      <dd>{row.issn ?? "—"}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Scopus</dt>
                      <dd>{row.scopusIndexStatus ?? "—"}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">JCR</dt>
                      <dd>
                        {row.jcrImpactFactor != null ? `IF ${row.jcrImpactFactor}` : "—"}
                        {row.jcrQuartile && row.jcrQuartile !== "NONE"
                          ? ` (${row.jcrQuartile})`
                          : ""}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">SJR / ABDC</dt>
                      <dd>
                        {row.sjrQuartile && row.sjrQuartile !== "NONE" ? `SJR ${row.sjrQuartile}` : "—"}
                        {row.abdcRanking && row.abdcRanking !== "NONE"
                          ? ` · ABDC ${row.abdcRanking.replace("_STAR", "*")}`
                          : ""}
                      </dd>
                    </div>
                  </dl>
                ) : (
                  <p className="text-xs text-slate-500">No match found in catalogue.</p>
                )}
              </div>
            ))}
          </div>

          {/* Desktop table */}
          <div className="sb-card hidden overflow-x-auto p-0 sm:block">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50/80 text-slate-600 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-300">
                <tr>
                  <th className="px-4 py-3 font-semibold">Input / Journal</th>
                  <th className="px-3 py-3 font-semibold">ISSN</th>
                  <th className="px-3 py-3 font-semibold">Scopus</th>
                  <th className="px-3 py-3 font-semibold">WoS</th>
                  <th className="px-3 py-3 font-semibold">JCR</th>
                  <th className="px-3 py-3 font-semibold">SJR</th>
                  <th className="px-3 py-3 font-semibold">ABDC</th>
                  <th className="px-3 py-3 font-semibold">OA</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800">
                {rows.map((row, idx) => (
                  <tr key={`${row.input}-${idx}`}>
                    <td className="px-4 py-3 font-medium">
                      {row.matched && row.id ? (
                        <Link
                          href={`/journal-finder/${row.id}`}
                          prefetch={false}
                          className="text-blue-700 hover:underline dark:text-blue-300"
                        >
                          {row.title}
                        </Link>
                      ) : (
                        <span className="text-slate-500">{row.input} (not found)</span>
                      )}
                    </td>
                    <td className="px-3 py-3 tabular-nums">{row.issn ?? "—"}</td>
                    <td className="px-3 py-3">{row.scopusIndexStatus ?? "—"}</td>
                    <td className="px-3 py-3">{row.wosIndex !== "NONE" ? row.wosIndex : "—"}</td>
                    <td className="px-3 py-3 tabular-nums">
                      {row.jcrImpactFactor != null ? row.jcrImpactFactor : "—"}
                      {row.jcrQuartile && row.jcrQuartile !== "NONE" ? ` (${row.jcrQuartile})` : ""}
                    </td>
                    <td className="px-3 py-3 tabular-nums">
                      {row.sjrScore != null ? row.sjrScore : "—"}
                      {row.sjrQuartile && row.sjrQuartile !== "NONE" ? ` (${row.sjrQuartile})` : ""}
                    </td>
                    <td className="px-3 py-3">
                      {row.abdcRanking && row.abdcRanking !== "NONE"
                        ? `${row.abdcRanking.replace("_STAR", "*")}${row.abdcYear ? ` (${row.abdcYear})` : ""}`
                        : "—"}
                    </td>
                    <td className="px-3 py-3">
                      {row.openAccess && row.openAccess !== "UNKNOWN" ? row.openAccess : "—"}
                      {row.openAlexDoajListed ? " · DOAJ" : ""}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
