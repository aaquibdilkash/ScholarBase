"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Check,
  Copy,
  Download,
  FileSpreadsheet,
  Filter,
  Loader2,
  Plus,
  Search,
  Sparkles,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { compileAllDatabaseQueries } from "@/lib/synth/boolean";
import { FRAMEWORK_ROLES } from "@/lib/synth/constants";
import { deduplicateRecords, parseBibliographicFile } from "@/lib/synth/parsers";
import type {
  ConceptBlock,
  JournalTierBadge,
  ParsedBibRecord,
  PaperCandidate,
  SearchDatabaseTarget,
  SynthFramework,
} from "@/lib/synth/types";
import { JournalTierBadges } from "./JournalTierBadges";
import { Select } from "@/components/ui/Select";
import {
  exportCitationsBibtex,
  exportCitationsRis,
  exportTaggedTriageXlsx,
} from "./clientExports";
import { useToast } from "@/components/ui/Toast";

type TaggedBibRecord = ParsedBibRecord & {
  journalTier: JournalTierBadge | null;
};

const DB_LABELS: Record<SearchDatabaseTarget, string> = {
  OPENALEX: "OpenAlex",
  SCOPUS: "Scopus",
  WOS: "Web of Science",
  PUBMED: "PubMed",
  IEEE: "IEEE Xplore",
};

export function FreeToolsSuite() {
  const { toast } = useToast();
  const [activeTool, setActiveTool] = useState<"tagger" | "boolean">("tagger");

  // --- Tool 1: RIS/BIB/CSV Journal-Tier Tagger & Deduplicator ---
  const [records, setRecords] = useState<TaggedBibRecord[]>([]);
  const [duplicatesSkipped, setDuplicatesSkipped] = useState(0);
  const [tagging, setTagging] = useState(false);
  const [tierFilter, setTierFilter] = useState<"all" | "abdc_top" | "scopus_q1" | "wos">("all");

  // --- Tool 2: PRISMA-S Boolean Query Builder & OpenAlex Live Preview ---
  const [framework, setFramework] = useState<SynthFramework>("PICO");
  const [blocks, setBlocks] = useState<ConceptBlock[]>([
    { id: "b1", role: "Population / Context", terms: ["emerging markets", "SMEs"] },
    { id: "b2", role: "Intervention / Exposure", terms: ["ESG disclosure", "green finance"] },
    { id: "b3", role: "Outcome", terms: ["firm performance", "cost of capital"] },
  ]);
  const [newTermInputs, setNewTermInputs] = useState<Record<string, string>>({});
  const [copiedDb, setCopiedDb] = useState<SearchDatabaseTarget | null>(null);
  const [abdcPreviewFilter, setAbdcPreviewFilter] = useState<string>("");
  const [scopusPreviewFilter, setScopusPreviewFilter] = useState<string>("");
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewResults, setPreviewResults] = useState<PaperCandidate[]>([]);

  const compiledQueries = useMemo(() => compileAllDatabaseQueries(blocks), [blocks]);

  const handleFileUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setTagging(true);
    try {
      const parsedAll: ParsedBibRecord[] = [];
      for (const file of Array.from(files)) {
        const text = await file.text();
        parsedAll.push(...parseBibliographicFile(file.name, text));
      }

      if (parsedAll.length === 0) {
        toast("No valid RIS, BibTeX, or CSV citations found in the uploaded file(s).", "error");
        return;
      }

      const dedup = deduplicateRecords(parsedAll);
      setDuplicatesSkipped(dedup.duplicatesSkipped);

      // Batch match ISSNs against ScholarBase's Journal table in chunks of 400
      const badgesByIdx = new Map<number, JournalTierBadge>();
      for (let start = 0; start < dedup.unique.length; start += 400) {
        const slice = dedup.unique.slice(start, start + 400);
        const res = await fetch("/api/synth/tag-journals", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            items: slice.map((item, offset) => ({
              index: start + offset,
              issn: item.journalIssn,
            })),
          }),
        });
        if (res.ok) {
          const data = (await res.json()) as { matches?: Record<string, JournalTierBadge> };
          for (const [k, badge] of Object.entries(data.matches ?? {})) {
            badgesByIdx.set(Number(k), badge);
          }
        }
      }

      const tagged: TaggedBibRecord[] = dedup.unique.map((r, idx) => ({
        ...r,
        journalTier: badgesByIdx.get(idx) ?? null,
      }));
      setRecords(tagged);
      toast(
        `Parsed ${parsedAll.length} records: ${tagged.length} unique (${dedup.duplicatesSkipped} duplicates removed).`,
        "success",
      );
    } catch {
      toast("Failed to parse bibliographic export.", "error");
    } finally {
      setTagging(false);
    }
  };

  const filteredRecords = useMemo(() => {
    return records.filter((r) => {
      if (tierFilter === "all") return true;
      if (!r.journalTier) return false;
      if (tierFilter === "abdc_top") {
        return r.journalTier.abdcRanking === "A_STAR" || r.journalTier.abdcRanking === "A";
      }
      if (tierFilter === "scopus_q1") {
        return r.journalTier.scopusQuartile === "Q1";
      }
      if (tierFilter === "wos") {
        return r.journalTier.wosIndex !== "NONE";
      }
      return true;
    });
  }, [records, tierFilter]);

  const rankedCount = useMemo(
    () => records.filter((r) => r.journalTier !== null).length,
    [records],
  );

  const handleFrameworkChange = (next: SynthFramework) => {
    setFramework(next);
    const roles = FRAMEWORK_ROLES[next];
    setBlocks(
      roles.map((role, idx) => ({
        id: `${next}-${idx}`,
        role,
        terms: blocks[idx]?.terms ?? [],
      })),
    );
  };

  const addTermToBlock = (blockId: string) => {
    const raw = (newTermInputs[blockId] ?? "").trim();
    if (!raw) return;
    setBlocks((prev) =>
      prev.map((b) =>
        b.id === blockId && !b.terms.includes(raw)
          ? { ...b, terms: [...b.terms, raw] }
          : b,
      ),
    );
    setNewTermInputs((prev) => ({ ...prev, [blockId]: "" }));
  };

  const removeTerm = (blockId: string, term: string) => {
    setBlocks((prev) =>
      prev.map((b) =>
        b.id === blockId ? { ...b, terms: b.terms.filter((t) => t !== term) } : b,
      ),
    );
  };

  const runLivePreview = async () => {
    const q = compiledQueries.OPENALEX;
    if (!q) {
      toast("Add at least one search term first.", "error");
      return;
    }
    setPreviewLoading(true);
    try {
      const params = new URLSearchParams({ q, perPage: "10" });
      if (abdcPreviewFilter) params.set("abdc", abdcPreviewFilter);
      if (scopusPreviewFilter) params.set("scopus", scopusPreviewFilter);
      const res = await fetch(`/api/synth/search?${params.toString()}`);
      const data = (await res.json()) as { results?: PaperCandidate[]; error?: string };
      if (!res.ok) {
        toast(data.error || "Search preview failed.", "error");
        return;
      }
      setPreviewResults(data.results ?? []);
    } catch {
      toast("Network error while previewing OpenAlex.", "error");
    } finally {
      setPreviewLoading(false);
    }
  };

  return (
    <section className="rounded-3xl border border-slate-200/80 bg-white/85 p-4 shadow-sm backdrop-blur-md sm:p-6 dark:border-slate-800 dark:bg-slate-900/80">
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
            <Sparkles className="h-3.5 w-3.5" />
            Free Public Toolkit · No Login Required
          </span>
          <h2 className="mt-2 text-lg font-bold text-slate-950 sm:text-xl dark:text-slate-50">
            Instant PRISMA Prep Tools
          </h2>
        </div>

        <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-slate-100 p-1 dark:bg-slate-800/80">
          <button
            type="button"
            onClick={() => setActiveTool("tagger")}
            className={`rounded-xl px-3 py-2 text-xs font-semibold transition sm:text-sm ${
              activeTool === "tagger"
                ? "bg-white text-slate-950 shadow-sm dark:bg-slate-950 dark:text-white"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
            }`}
          >
            .RIS / .BIB Tier Tagger
          </button>
          <button
            type="button"
            onClick={() => setActiveTool("boolean")}
            className={`rounded-xl px-3 py-2 text-xs font-semibold transition sm:text-sm ${
              activeTool === "boolean"
                ? "bg-white text-slate-950 shadow-sm dark:bg-slate-950 dark:text-white"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
            }`}
          >
            Boolean Query Translator
          </button>
        </div>
      </div>

      {activeTool === "tagger" ? (
        <div className="space-y-4">
          <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50/70 px-4 py-7 text-center transition hover:border-sky-500 hover:bg-sky-50/40 dark:border-slate-700 dark:bg-slate-950/50 dark:hover:border-sky-500">
            <input
              type="file"
              accept=".ris,.bib,.csv,.txt"
              multiple
              className="sr-only"
              onChange={(e) => handleFileUpload(e.target.files)}
            />
            {tagging ? (
              <Loader2 className="h-8 w-8 animate-spin text-sky-600" />
            ) : (
              <UploadCloud className="h-8 w-8 text-sky-600 dark:text-sky-400" />
            )}
            <p className="mt-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
              Drop Scopus, Web of Science, PubMed, or Google Scholar exports
            </p>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              Supports multiple <code>.ris</code>, <code>.bib</code>, or <code>.csv</code> files · Deduplicates &amp; tags ABDC A*/A, Scopus Q1–Q4 &amp; WoS in seconds
            </p>
          </label>

          {records.length > 0 && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <div className="rounded-2xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-950">
                  <div className="text-[11px] font-medium text-slate-500">Unique Records</div>
                  <div className="text-xl font-bold text-slate-950 dark:text-white">{records.length}</div>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-950">
                  <div className="text-[11px] font-medium text-slate-500">Duplicates Removed</div>
                  <div className="text-xl font-bold text-amber-600">{duplicatesSkipped}</div>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-950">
                  <div className="text-[11px] font-medium text-slate-500">Ranked Journals</div>
                  <div className="text-xl font-bold text-emerald-600">{rankedCount}</div>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-950">
                  <div className="text-[11px] font-medium text-slate-500">Filtered View</div>
                  <div className="text-xl font-bold text-sky-600">{filteredRecords.length}</div>
                </div>
              </div>

              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Filter className="mr-1 h-3.5 w-3.5 text-slate-500" />
                  {(
                    [
                      ["all", "All"],
                      ["abdc_top", "ABDC A* / A"],
                      ["scopus_q1", "Scopus Q1"],
                      ["wos", "WoS Indexed"],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setTierFilter(key)}
                      className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                        tierFilter === key
                          ? "bg-slate-900 text-white dark:bg-sky-600"
                          : "bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      exportTaggedTriageXlsx(
                        filteredRecords.map((r) => ({
                          ...r,
                          abdcRanking: r.journalTier?.abdcRanking,
                          scopusQuartile: r.journalTier?.scopusQuartile,
                          wosIndex: r.journalTier?.wosIndex,
                          jcrImpactFactor: r.journalTier?.jcrImpactFactor,
                        })),
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5" />
                    Export .xlsx
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      exportCitationsRis(
                        filteredRecords.map((r) => ({
                          ...r,
                          abdcRanking: r.journalTier?.abdcRanking,
                          scopusQuartile: r.journalTier?.scopusQuartile,
                          wosIndex: r.journalTier?.wosIndex,
                        })),
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    <Download className="h-3.5 w-3.5" />
                    .RIS
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      exportCitationsBibtex(
                        filteredRecords.map((r) => ({
                          ...r,
                          abdcRanking: r.journalTier?.abdcRanking,
                          scopusQuartile: r.journalTier?.scopusQuartile,
                          wosIndex: r.journalTier?.wosIndex,
                        })),
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    <Download className="h-3.5 w-3.5" />
                    .BIB
                  </button>
                </div>
              </div>

              <div className="max-h-96 space-y-2 overflow-y-auto pr-1">
                {filteredRecords.slice(0, 60).map((rec, idx) => (
                  <div
                    key={`${rec.title}-${idx}`}
                    className="rounded-2xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-950"
                  >
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {rec.title}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                          {rec.authors.slice(0, 3).join(", ") || "Unknown authors"}
                          {rec.publicationYear ? ` · ${rec.publicationYear}` : ""}
                          {rec.journalName ? ` · ${rec.journalName}` : ""}
                        </p>
                      </div>
                      <JournalTierBadges
                        abdcRanking={rec.journalTier?.abdcRanking}
                        scopusQuartile={rec.journalTier?.scopusQuartile}
                        wosIndex={rec.journalTier?.wosIndex}
                        jcrImpactFactor={rec.journalTier?.jcrImpactFactor}
                      />
                    </div>
                  </div>
                ))}
                {filteredRecords.length > 60 && (
                  <p className="py-2 text-center text-xs text-slate-500">
                    Showing 60 of {filteredRecords.length} records. Export .xlsx / .ris for the complete tagged dataset.
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              Framework:
            </span>
            {(["PICO", "SPIDER", "PCC", "CUSTOM"] as SynthFramework[]).map((fw) => (
              <button
                key={fw}
                type="button"
                onClick={() => handleFrameworkChange(fw)}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                  framework === fw
                    ? "bg-slate-900 text-white dark:bg-sky-600"
                    : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                }`}
              >
                {fw}
              </button>
            ))}
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            {blocks.map((block) => (
              <div
                key={block.id}
                className="rounded-2xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-950"
              >
                <div className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-slate-400">
                  {block.role}
                </div>
                <div className="mb-2.5 flex flex-wrap gap-1.5">
                  {block.terms.map((term) => (
                    <span
                      key={term}
                      className="inline-flex items-center gap-1 rounded-full bg-sky-500/10 px-2.5 py-1 text-xs font-medium text-sky-800 dark:text-sky-200"
                    >
                      {term}
                      <button
                        type="button"
                        onClick={() => removeTerm(block.id, term)}
                        aria-label={`Remove ${term}`}
                        className="rounded-full p-0.5 hover:bg-sky-500/20"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={newTermInputs[block.id] ?? ""}
                    onChange={(e) =>
                      setNewTermInputs((prev) => ({
                        ...prev,
                        [block.id]: e.target.value,
                      }))
                    }
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        addTermToBlock(block.id);
                      }
                    }}
                    placeholder="Add synonym & press Enter..."
                    className="sb-input !py-1.5 !text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => addTermToBlock(block.id)}
                    className="shrink-0 rounded-xl bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-white dark:bg-sky-600"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2">
            {(Object.keys(DB_LABELS) as SearchDatabaseTarget[]).map((db) => (
              <div
                key={db}
                className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3 dark:border-slate-800 dark:bg-slate-950/70"
              >
                <div className="mb-1 flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    {DB_LABELS[db]}
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      await navigator.clipboard.writeText(compiledQueries[db]);
                      setCopiedDb(db);
                      setTimeout(() => setCopiedDb(null), 1500);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-semibold text-sky-700 hover:bg-sky-500/10 dark:text-sky-300"
                  >
                    {copiedDb === db ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                    {copiedDb === db ? "Copied" : "Copy"}
                  </button>
                </div>
                <code className="block break-words text-[11px] text-slate-700 dark:text-slate-300">
                  {compiledQueries[db] || "Add terms above to compile syntax."}
                </code>
              </div>
            ))}
          </div>

          {/* Live OpenAlex + Quality Filter Preview */}
          <div className="flex flex-col gap-2 rounded-2xl border border-sky-500/20 bg-sky-500/5 p-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <Select
                value={abdcPreviewFilter}
                onChange={(e) => setAbdcPreviewFilter(e.target.value)}
                aria-label="Filter preview by ABDC tier"
                containerClassName="w-full sm:w-auto"
                className="!py-1.5 !text-xs"
              >
                <option value="">Any ABDC Tier</option>
                <option value="A_STAR">ABDC A* Only</option>
                <option value="A_STAR,A">ABDC A* &amp; A</option>
              </Select>
              <Select
                value={scopusPreviewFilter}
                onChange={(e) => setScopusPreviewFilter(e.target.value)}
                aria-label="Filter preview by Scopus quartile"
                containerClassName="w-full sm:w-auto"
                className="!py-1.5 !text-xs"
              >
                <option value="">Any Scopus Quartile</option>
                <option value="Q1">Scopus Q1</option>
                <option value="Q1,Q2">Scopus Q1 &amp; Q2</option>
              </Select>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={runLivePreview}
                disabled={previewLoading}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60 dark:bg-sky-600"
              >
                {previewLoading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Search className="h-3.5 w-3.5" />
                )}
                Preview OpenAlex Hits
              </button>
              <Link
                href="/synth"
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-900 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              >
                Save in ScholarSynth
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>

          {previewResults.length > 0 && (
            <div className="space-y-2">
              {previewResults.map((p) => (
                <div
                  key={p.tempId}
                  className="rounded-2xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-950"
                >
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <p className="text-sm font-semibold text-slate-950 dark:text-slate-100">
                        {p.title}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                        {p.authors.slice(0, 3).join(", ")}
                        {p.publicationYear ? ` · ${p.publicationYear}` : ""}
                        {p.journalName ? ` · ${p.journalName}` : ""} · Citations: {p.citationCount}
                      </p>
                    </div>
                    <JournalTierBadges
                      abdcRanking={p.journalTier?.abdcRanking}
                      scopusQuartile={p.journalTier?.scopusQuartile}
                      wosIndex={p.journalTier?.wosIndex}
                      jcrImpactFactor={p.journalTier?.jcrImpactFactor}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
