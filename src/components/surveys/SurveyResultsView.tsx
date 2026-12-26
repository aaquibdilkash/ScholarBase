"use client";

import { reportError } from "@/lib/report-error";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, Copy, Download, Loader2, Trash2 } from "lucide-react";
import type { QuestionResult, SurveyResults } from "@/types/survey";
import { useToast } from "@/components/ui/Toast";
import { useAuthModal } from "@/components/interactions/AuthModal";
import { ConfirmationModal } from "@/components/ui/ConfirmationModal";
import { useUser } from "@/hooks/useUser";
import { deleteSurveyResponse } from "@/app/actions/surveys";
import { buildSpssSyntax } from "@/lib/surveys/export";
import {
  computeCronbachAlpha,
  computeNumericStats,
  extractNumericAnswers,
  generateApaMethodsParagraph,
} from "@/lib/surveys/stats";

type ExportFormat = "xlsx" | "csv" | "numeric_csv";
type ExportStatus = "QUEUED" | "RUNNING" | "DONE" | "FAILED";
type StoredExportJob = { jobId: string; surveyId: string; format: ExportFormat };

const exportStorageKey = (surveyId: string) => `scholarbase:survey-export:${surveyId}`;

function mapValueToLabel(q: QuestionResult, value: unknown): string {
  // If Prisma already returned an array, handle it directly
  if (Array.isArray(value)) {
    return value
      .map((v: string) => {
        const opt = q.options.find((o) => o.value === v);
        return opt?.label || v;
      })
      .join(", ");
  }

  // If it's still a string, try parsing it just in case
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      if (Array.isArray(parsed)) {
        return parsed
          .map((v: string) => {
            const opt = q.options.find((o) => o.value === v);
            return opt?.label || v;
          })
          .join(", ");
      }
    } catch {}
  }

  // Fallback for single choice / dropdown / raw string
  const opt = q.options.find((o) => o.value === String(value));
  return opt?.label || String(value);
}

export function SurveyResultsView({
  survey,
  surveyId,
}: {
  survey: SurveyResults | null;
  surveyId?: string;
}) {
  const [activeQuestion, setActiveQuestion] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"summary" | "responses" | "crosstab">("summary");
  const [crosstabRowKey, setCrosstabRowKey] = useState<string>("__condition__");
  const [crosstabColId, setCrosstabColId] = useState<string>(
    () =>
      survey?.questions.find(
        (q) =>
          q.type === "MULTIPLE_CHOICE" ||
          q.type === "DROPDOWN" ||
          q.type === "LIKERT_SCALE" ||
          q.type === "RATING",
      )?.id ?? "",
  );
  const [deletedIds, setDeletedIds] = useState<Set<string>>(new Set());
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [exportJob, setExportJob] = useState<StoredExportJob | null>(null);
  const [startingFormat, setStartingFormat] = useState<ExportFormat | null>(null);
  const [exportStatus, setExportStatus] = useState<ExportStatus | null>(null);
  const [exportDownloadUrl, setExportDownloadUrl] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const router = useRouter();
  const { toast } = useToast();
  const { openAuthModal } = useAuthModal();
  const { user, loading: authLoading } = useUser();

  useEffect(() => {
    if (!surveyId) return;
    const raw = window.localStorage.getItem(exportStorageKey(surveyId));
    if (!raw) return;
    try {
      const stored = JSON.parse(raw) as StoredExportJob;
      if (stored.surveyId === surveyId && stored.jobId && stored.format) {
        setExportJob(stored);
        setExportStatus("QUEUED");
      }
    } catch {
      window.localStorage.removeItem(exportStorageKey(surveyId));
    }
  }, [surveyId]);

  useEffect(() => {
    if (!exportJob) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const poll = async () => {
      try {
        const response = await fetch(`/api/exports/${exportJob.jobId}`, { cache: "no-store" });
        if (!response.ok) {
          const body = await response.json().catch(() => null) as { error?: string } | null;
          throw new Error(body?.error ?? "Export status check failed");
        }
        const status = await response.json() as {
          status: ExportStatus;
          downloadUrl?: string;
          error?: string | null;
        };
        if (cancelled) return;
        setExportStatus(status.status);
        if (status.status === "DONE" && status.downloadUrl) {
          setExportDownloadUrl(status.downloadUrl);
          return;
        }
        if (status.status === "FAILED") {
          setExportError(status.error ?? "Export failed. Please try again.");
          window.localStorage.removeItem(exportStorageKey(exportJob.surveyId));
          return;
        }
        timer = setTimeout(poll, 2000);
      } catch (error) {
        if (cancelled) return;
        setExportError(error instanceof Error ? error.message : "Could not check export status.");
        setExportStatus("FAILED");
        window.localStorage.removeItem(exportStorageKey(exportJob.surveyId));
      }
    };

    void poll();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [exportJob]);

  if (!survey) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center dark:bg-slate-900 dark:border-slate-700">
        <p className="text-slate-500 dark:text-slate-300">No results available yet.</p>
      </div>
    );
  }

  const totalResponses = survey.totalResponses;

  function safeParse(str: string) {
    try {
      return JSON.parse(str);
    } catch {
      return [str];
    }
  }

  const handleDownload = async (format: ExportFormat) => {
    if (!surveyId) return;
    if (authLoading) return;
    if (!user) {
      openAuthModal();
      return;
    }

    if (exportJob?.format === format) {
      if (exportStatus === "FAILED") {
        window.localStorage.removeItem(exportStorageKey(surveyId));
        setExportJob(null);
        setExportStatus(null);
        setExportError(null);
        setExportDownloadUrl(null);
      } else {
      if (exportStatus === "DONE" && exportDownloadUrl) {
        const tempLink = document.createElement("a");
        tempLink.href = exportDownloadUrl;
        tempLink.download = `ScholarBase_${survey.title.replace(/[^a-zA-Z0-9_-]/g, "_")}${format === "numeric_csv" ? "_numeric.csv" : `.${format}`}`;
        document.body.appendChild(tempLink);
        tempLink.click();
        document.body.removeChild(tempLink);
        window.localStorage.removeItem(exportStorageKey(surveyId));
        setExportJob(null);
        setExportStatus(null);
        setExportDownloadUrl(null);
        toast(`${format.toUpperCase()} response sheet downloaded.`, "success");
      }
      return;
      }
    }
    if (exportJob && exportStatus !== "FAILED") return;
    if (startingFormat) return;

    try {
      setStartingFormat(format);
      setExportError(null);
      const trigger = await fetch(`/api/surveys/${surveyId}/export?format=${format}`);
      if (!trigger.ok) {
        if (trigger.status === 401) {
            setStartingFormat(null);
          openAuthModal();
          return;
        }
        const body = await trigger.json().catch(() => null) as { error?: string } | null;
        throw new Error(body?.error ?? "Failed to queue export");
      }
      const { jobId } = await trigger.json() as { jobId: string };
      const stored = { jobId, surveyId, format } satisfies StoredExportJob;
      window.localStorage.setItem(exportStorageKey(surveyId), JSON.stringify(stored));
      setExportJob(stored);
      setExportStatus("QUEUED");
      setStartingFormat(null);
      toast(`${format.toUpperCase()} is being prepared. You can leave this page and return later.`, "success");
    } catch (error) {
      setStartingFormat(null);
      reportError("Download failed:", error);
      toast(error instanceof Error ? error.message : "Could not start the response export.", "error");
    }
  };

  const exportInProgress =
    !!exportJob && (exportStatus === "QUEUED" || exportStatus === "RUNNING");
  const exportReady = !!exportJob && exportStatus === "DONE" && !!exportDownloadUrl;
  const exportStarting = !!startingFormat;

  const getQuestionStats = (q: QuestionResult) => {
    const answers = q.answers.map((a) => a.value);
    const total = answers.length;

    if (q.type === "RATING" || q.type === "LINEAR_SCALE" || q.type === "SLIDER" || q.type === "NUMBER") {
      const numericValues = extractNumericAnswers(q.answers);
      const summary = computeNumericStats(numericValues);
      const distribution: Record<string, number> = {};
      numericValues.forEach((v) => {
        distribution[v] = (distribution[v] || 0) + 1;
      });

      return {
        total,
        avg: summary ? summary.mean.toFixed(2) : "0",
        numericStats: summary,
        distribution,
      };
    }

    if (q.type === "MULTIPLE_CHOICE" || q.type === "DROPDOWN") {
      const counts: Record<string, number> = {};
      answers.forEach((a) => {
        const label = mapValueToLabel(q, a);
        counts[label] = (counts[label] || 0) + 1;
      });
      return { total, counts };
    }

    if (q.type === "CHECKBOXES") {
      const counts: Record<string, number> = {};
      answers.forEach((a) => {
        const vals = Array.isArray(a)
          ? a
          : typeof a === "string"
          ? safeParse(a)
          : [a];

        if (Array.isArray(vals)) {
          vals.forEach((v: string) => {
            const label = mapValueToLabel(q, v);
            counts[label] = (counts[label] || 0) + 1;
          });
        }
      });
      return { total, counts };
    }

    if (q.type === "LIKERT_SCALE") {
      const counts: Record<string, number> = {};
      const ordinalByValue = new Map(q.options.map((opt, idx) => [opt.value, idx + 1]));
      const numericValues: number[] = [];
      answers.forEach((a) => {
        const key = String(a);
        counts[key] = (counts[key] || 0) + 1;
        const score = ordinalByValue.get(key);
        if (score !== undefined) numericValues.push(score);
      });
      const orderedCounts: Record<string, number> = {};
      q.options.forEach((opt) => {
        orderedCounts[opt.label] = counts[opt.value] || 0;
      });
      const numericStats = computeNumericStats(numericValues);
      return { total, counts: orderedCounts, numericStats };
    }

    if (q.type === "MATRIX_LIKERT") {
      const columns = q.columnLabels ?? [];
      const rows = q.options.map((row) => {
        const counts: Record<string, number> = {};
        columns.forEach((col) => {
          counts[col] = 0;
        });
        let answered = 0;
        answers.forEach((a) => {
          const obj =
            a && typeof a === "object" && !Array.isArray(a)
              ? (a as Record<string, unknown>)
              : null;
          if (!obj) return;
          const idx = Number(obj[row.value]);
          if (Number.isInteger(idx) && idx >= 1 && idx <= columns.length) {
            counts[columns[idx - 1]] += 1;
            answered += 1;
          }
        });
        return { label: row.label, counts, answered };
      });
      const matrixVectors = answers
        .map((a) => {
          const obj =
            a && typeof a === "object" && !Array.isArray(a)
              ? (a as Record<string, unknown>)
              : null;
          if (!obj) return null;
          return q.options.map((row) => Number(obj[row.value]));
        })
        .filter((v): v is number[] => v !== null);
      const cronbachAlpha =
        q.matrixMode !== "MULTIPLE" ? computeCronbachAlpha(matrixVectors) : null;
      return { total, rows, cronbachAlpha };
    }

    return { total, answers: answers.filter((a) => a) };
  };

  const visibleIndividual = (survey.individualResponses ?? []).filter(
    (r) => !deletedIds.has(r.id),
  );
  const speederCount = visibleIndividual.filter((r) => r.isSpeeder).length;
  const failedAttentionCount = visibleIndividual.filter((r) => r.failedAttentionChecks > 0).length;
  const screenedOutCount = visibleIndividual.filter((r) => r.screenedOut).length;
  const validDurations = visibleIndividual
    .map((r) => r.durationSeconds)
    .filter((d): d is number => typeof d === "number" && Number.isFinite(d))
    .toSorted((a, b) => a - b);
  const medianSeconds =
    validDurations.length > 0
      ? validDurations[Math.floor(validDurations.length / 2)]
      : null;

  const handleDownloadSpssSyntax = () => {
    const syntax = buildSpssSyntax({
      title: survey.title,
      privacy: "ANONYMOUS",
      questions: survey.questions.map((q) => ({
        id: q.id,
        type: q.type,
        title: q.title,
        required: false,
        order: q.order,
        minValue: q.minValue ?? null,
        maxValue: q.maxValue ?? null,
        archivedAt: q.archivedAt ? new Date(q.archivedAt) : null,
        shuffleOptions: false,
        skipLogic: null,
        columnLabels: q.columnLabels ?? null,
        matrixMode: q.matrixMode,
        options: q.options,
      })),
    });
    const blob = new Blob([syntax], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `ScholarBase_${survey.title.replace(/[^a-zA-Z0-9_-]/g, "_")}.sps`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast("SPSS syntax (.sps) downloaded.", "success");
  };

  const handleCopyApaParagraph = () => {
    const text = generateApaMethodsParagraph({
      title: survey.title,
      totalResponses: Math.max(0, totalResponses - deletedIds.size),
      institutionName: survey.institutionName,
      irbProtocolId: survey.irbProtocolId,
      consentRequired: survey.consentRequired,
      medianSeconds,
      speederCount,
      failedAttentionCount,
      screenedOutCount,
    });
    void navigator.clipboard?.writeText(text);
    toast("APA Methods paragraph copied to clipboard!", "success");
  };

  const handleDeleteResponse = async (responseId: string) => {
    if (!surveyId) return;
    setDeletingId(responseId);
    try {
      const res = await deleteSurveyResponse(surveyId, responseId);
      if (res.success) {
        setDeletedIds((prev) => new Set(prev).add(responseId));
        setConfirmDeleteId(null);
        toast("Response removed.", "success");
        router.refresh();
      } else {
        toast(res.error ?? "Failed to remove response.", "error");
      }
    } catch {
      toast("Failed to remove response.", "error");
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 flex min-w-0 max-w-full flex-col gap-4 dark:bg-slate-900 dark:border-slate-700">
        <div className="min-w-0 max-w-full">
          <h2 className="mb-1.5 wrap-break-word text-lg font-semibold text-slate-800 dark:text-white">
            {survey.title}
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-300">
            Total Responses:{" "}
            <strong className="text-slate-800 dark:text-white">
              {Math.max(0, totalResponses - deletedIds.size)}
            </strong>
          </p>
        </div>
        <div className="flex w-full min-w-0 flex-wrap items-stretch gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
          {surveyId && (
            <>
              <button
                type="button"
                onClick={() => handleDownload("xlsx")}
                disabled={authLoading || exportStarting || exportInProgress || (!!exportJob && exportJob.format !== "xlsx")}
                className="sb-button-soft text-xs sm:text-sm inline-flex min-w-0 items-center justify-center gap-2 whitespace-nowrap px-3 py-2 text-center disabled:opacity-50"
              >
                {startingFormat === "xlsx" || (exportJob?.format === "xlsx" && exportInProgress) ? (
                  <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                ) : (
                  <Download className="h-4 w-4 shrink-0" />
                )}
                <span className="flex min-w-0 flex-col items-start leading-tight">
                  {startingFormat === "xlsx" || (exportJob?.format === "xlsx" && exportInProgress) ? (
                    <span className="font-medium">Starting XLSX...</span>
                  ) : exportJob?.format === "xlsx" && exportReady ? (
                    <span className="font-medium">Download XLSX</span>
                  ) : (
                    <>
                      <span className="font-semibold">XLSX</span>
                      <span className="text-[11px] font-normal opacity-80">
                        Codebook + Data
                      </span>
                    </>
                  )}
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleDownload("csv")}
                disabled={authLoading || exportStarting || exportInProgress || (!!exportJob && exportJob.format !== "csv")}
                className="sb-button-soft text-xs sm:text-sm inline-flex min-w-0 items-center justify-center gap-2 whitespace-nowrap px-3 py-2 text-center disabled:opacity-50"
              >
                {startingFormat === "csv" || (exportJob?.format === "csv" && exportInProgress) ? (
                  <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                ) : (
                  <Download className="h-4 w-4 shrink-0" />
                )}
                <span className="flex min-w-0 flex-col items-start leading-tight">
                  {startingFormat === "csv" || (exportJob?.format === "csv" && exportInProgress) ? (
                    <span className="font-medium">Starting CSV...</span>
                  ) : exportJob?.format === "csv" && exportReady ? (
                    <span className="font-medium">Download CSV</span>
                  ) : (
                    <>
                      <span className="font-semibold">CSV</span>
                      <span className="text-[11px] font-normal opacity-80">
                        R / Python / Stata
                      </span>
                    </>
                  )}
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleDownload("numeric_csv")}
                disabled={authLoading || exportStarting || exportInProgress || (!!exportJob && exportJob.format !== "numeric_csv")}
                className="sb-button-soft text-xs sm:text-sm inline-flex min-w-0 items-center justify-center gap-2 whitespace-nowrap px-3 py-2 text-center disabled:opacity-50"
              >
                {startingFormat === "numeric_csv" || (exportJob?.format === "numeric_csv" && exportInProgress) ? (
                  <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                ) : (
                  <Download className="h-4 w-4 shrink-0" />
                )}
                <span className="flex min-w-0 flex-col items-start leading-tight">
                  {startingFormat === "numeric_csv" || (exportJob?.format === "numeric_csv" && exportInProgress) ? (
                    <span className="font-medium">Starting Numeric CSV...</span>
                  ) : exportJob?.format === "numeric_csv" && exportReady ? (
                    <span className="font-medium">Download Numeric CSV</span>
                  ) : (
                    <>
                      <span className="font-semibold">Numeric CSV</span>
                      <span className="text-[11px] font-normal opacity-80">for SPSS .sps</span>
                    </>
                  )}
                </span>
              </button>

              <button
                type="button"
                onClick={handleDownloadSpssSyntax}
                className="sb-button-soft text-xs sm:text-sm inline-flex min-w-0 items-center justify-center gap-2 whitespace-nowrap px-3 py-2 text-center"
              >
                <Download className="h-4 w-4 shrink-0" />
                <span className="flex min-w-0 flex-col items-start leading-tight">
                  <span className="font-semibold">SPSS</span>
                  <span className="text-[11px] font-normal opacity-80">.sps syntax</span>
                </span>
              </button>

              <button
                type="button"
                onClick={handleCopyApaParagraph}
                className="sb-button-soft text-xs sm:text-sm inline-flex min-w-0 items-center justify-center gap-2 whitespace-nowrap px-3 py-2 text-center"
              >
                <Copy className="h-4 w-4 shrink-0" />
                <span className="font-semibold">APA Text</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* View Switcher Tabs */}
      {visibleIndividual.length > 0 && (
        <div className="flex gap-2 border-b border-slate-200 pb-2 dark:border-slate-700">
          <button
            type="button"
            onClick={() => setActiveTab("summary")}
            className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
              activeTab === "summary"
                ? "bg-blue-600 text-white"
                : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            }`}
          >
            Summary &amp; Stats
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("responses")}
            className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
              activeTab === "responses"
                ? "bg-blue-600 text-white"
                : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            }`}
          >
            Individual Responses ({visibleIndividual.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("crosstab")}
            className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
              activeTab === "crosstab"
                ? "bg-blue-600 text-white"
                : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            }`}
          >
            Cross-Tab
          </button>
        </div>
      )}

      {activeTab === "crosstab" && visibleIndividual.length > 0 && (() => {
        const choiceQuestions = survey.questions.filter(
          (q) =>
            q.type === "MULTIPLE_CHOICE" ||
            q.type === "DROPDOWN" ||
            q.type === "LIKERT_SCALE" ||
            q.type === "RATING",
        );
        const rowQ = choiceQuestions.find((q) => q.id === crosstabRowKey);
        const colQ = choiceQuestions.find((q) => q.id === crosstabColId);
        const matrix = new Map<string, Map<string, number>>();
        const colLabels = new Set<string>();

        if (colQ) {
          for (const r of visibleIndividual) {
            const rowLabel =
              crosstabRowKey === "__condition__"
                ? r.assignedCondition || "Unassigned"
                : rowQ && r.answers && r.answers[rowQ.id] !== undefined
                  ? mapValueToLabel(rowQ, r.answers[rowQ.id])
                  : "No answer";
            const colRaw = r.answers?.[colQ.id];
            if (colRaw === undefined || colRaw === null || colRaw === "") continue;
            const colLabel =
              colQ.type === "RATING" ? `${colRaw} ★` : mapValueToLabel(colQ, colRaw);
            colLabels.add(colLabel);
            let rowMap = matrix.get(rowLabel);
            if (!rowMap) {
              rowMap = new Map<string, number>();
              matrix.set(rowLabel, rowMap);
            }
            rowMap.set(colLabel, (rowMap.get(colLabel) ?? 0) + 1);
          }
        }
        const cols = [...colLabels].toSorted();
        const rows = [...matrix.entries()].toSorted(([a], [b]) => a.localeCompare(b));

        return (
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-900">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Group by (Rows)
                </label>
                <select
                  value={crosstabRowKey}
                  onChange={(e) => setCrosstabRowKey(e.target.value)}
                  className="sb-select h-10 w-full text-sm"
                >
                  <option value="__condition__">A/B Condition</option>
                  {choiceQuestions.map((q) => (
                    <option key={q.id} value={q.id}>
                      Q{q.order + 1}: {q.title.slice(0, 48)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Compare (Columns)
                </label>
                <select
                  value={crosstabColId}
                  onChange={(e) => setCrosstabColId(e.target.value)}
                  className="sb-select h-10 w-full text-sm"
                >
                  {choiceQuestions.length === 0 && <option value="">No choice questions</option>}
                  {choiceQuestions.map((q) => (
                    <option key={q.id} value={q.id}>
                      Q{q.order + 1}: {q.title.slice(0, 48)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {rows.length === 0 || cols.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500">
                No overlapping answers to cross-tabulate yet.
              </p>
            ) : (
              <>
                <div className="space-y-2 sm:hidden">
                  {rows.map(([rowLabel, counts]) => {
                    const rowTotal = [...counts.values()].reduce((a, b) => a + b, 0);
                    return (
                      <dl
                        key={rowLabel}
                        className="rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-700"
                      >
                        <dt className="mb-1 font-semibold text-slate-800 dark:text-slate-100">
                          {rowLabel} (n={rowTotal})
                        </dt>
                        {cols.map((c) => {
                          const n = counts.get(c) ?? 0;
                          const pct = rowTotal > 0 ? Math.round((n / rowTotal) * 100) : 0;
                          return (
                            <dd key={c} className="flex justify-between text-slate-600 dark:text-slate-300">
                              <span>{c}</span>
                              <span>{n} ({pct}%)</span>
                            </dd>
                          );
                        })}
                      </dl>
                    );
                  })}
                </div>
                <div className="hidden overflow-x-auto sm:block">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300">
                      <tr>
                        <th className="py-2 pr-3 font-semibold">Group</th>
                        {cols.map((c) => (
                          <th key={c} className="px-2 py-2 font-semibold">{c}</th>
                        ))}
                        <th className="py-2 pl-2 text-right font-semibold">n</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {rows.map(([rowLabel, counts]) => {
                        const rowTotal = [...counts.values()].reduce((a, b) => a + b, 0);
                        return (
                          <tr key={rowLabel}>
                            <td className="py-2 pr-3 font-medium text-slate-800 dark:text-slate-100">
                              {rowLabel}
                            </td>
                            {cols.map((c) => {
                              const n = counts.get(c) ?? 0;
                              const pct = rowTotal > 0 ? Math.round((n / rowTotal) * 100) : 0;
                              return (
                                <td key={c} className="px-2 py-2 text-slate-600 dark:text-slate-300">
                                  {n} <span className="text-slate-400">({pct}%)</span>
                                </td>
                              );
                            })}
                            <td className="py-2 pl-2 text-right font-semibold">{rowTotal}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        );
      })()}

      {exportJob && (
        <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900 dark:border-blue-900/60 dark:bg-blue-950/30 dark:text-blue-100" role="status">
          {exportInProgress && (
            <>
              <p className="font-semibold">Preparing your {exportJob.format.toUpperCase()} response sheet</p>
              <p className="mt-1">This can take longer for large surveys. You can leave this page; the export will continue and resume when you return.</p>
            </>
          )}
          {exportReady && <p className="font-semibold">Your {exportJob.format.toUpperCase()} response sheet is ready. Click the button above to download it.</p>}
          {exportStatus === "FAILED" && (
            <p className="font-semibold text-red-700 dark:text-red-300">{exportError ?? "The export failed. Click the export button to try again."}</p>
          )}
        </div>
      )}

      {startingFormat && !exportJob && (
        <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900 dark:border-blue-900/60 dark:bg-blue-950/30 dark:text-blue-100" role="status">
          Starting your {startingFormat.toUpperCase()} response sheet…
        </div>
      )}

      {activeTab === "responses" && visibleIndividual.length > 0 && (
        <div className="space-y-3">
          {/* Mobile stacked cards */}
          <div className="space-y-3 sm:hidden">
            {visibleIndividual.map((r) => (
              <dl
                key={r.id}
                className="rounded-xl border border-slate-200 bg-white p-4 text-xs dark:border-slate-700 dark:bg-slate-900 space-y-1.5"
              >
                <div className="flex justify-between gap-2">
                  <dt className="font-semibold text-slate-500">ID</dt>
                  <dd className="font-mono text-slate-800 dark:text-slate-200">{r.id.slice(-8)}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="font-semibold text-slate-500">Duration</dt>
                  <dd className="text-slate-800 dark:text-slate-200">
                    {r.durationSeconds !== null ? `${r.durationSeconds}s` : "—"}
                  </dd>
                </div>
                {r.assignedCondition && (
                  <div className="flex justify-between gap-2">
                    <dt className="font-semibold text-slate-500">Condition</dt>
                    <dd className="text-slate-800 dark:text-slate-200">{r.assignedCondition}</dd>
                  </div>
                )}
                {r.meta && Object.keys(r.meta).length > 0 && (
                  <div className="flex flex-wrap gap-1 pt-1">
                    {Object.entries(r.meta).map(([k, v]) => (
                      <span
                        key={k}
                        className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[10px] text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                      >
                        {k}: {v}
                      </span>
                    ))}
                  </div>
                )}
                <div className="flex flex-wrap gap-1 pt-1">
                  {r.isSpeeder && (
                    <span className="rounded bg-amber-100 px-2 py-0.5 font-semibold text-amber-800">Speeder</span>
                  )}
                  {r.failedAttentionChecks > 0 && (
                    <span className="rounded bg-red-100 px-2 py-0.5 font-semibold text-red-800">
                      Failed {r.failedAttentionChecks} attn
                    </span>
                  )}
                  {r.screenedOut && (
                    <span className="rounded bg-slate-200 px-2 py-0.5 font-semibold text-slate-700">Screened out</span>
                  )}
                </div>
                {survey.isOwner && (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(r.id)}
                    disabled={deletingId === r.id}
                    className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-red-600 hover:text-red-800 disabled:opacity-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Remove
                  </button>
                )}
              </dl>
            ))}
          </div>

          {/* Desktop table */}
          <div className="hidden overflow-x-auto rounded-2xl border border-slate-200 bg-white sm:block dark:border-slate-700 dark:bg-slate-900">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                <tr>
                  <th className="px-4 py-3">ID</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Duration</th>
                  <th className="px-4 py-3">Condition</th>
                  <th className="px-4 py-3">Panel IDs</th>
                  <th className="px-4 py-3">Quality Flags</th>
                  {survey.isOwner && <th className="px-4 py-3 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {visibleIndividual.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-3 font-mono text-xs">{r.id.slice(-8)}</td>
                    <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                      {r.createdAt.slice(0, 10)}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {r.durationSeconds !== null ? `${r.durationSeconds}s` : "—"}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                      {r.assignedCondition ?? "—"}
                    </td>
                    <td className="px-4 py-3">
                      {r.meta && Object.keys(r.meta).length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {Object.entries(r.meta).map(([k, v]) => (
                            <span
                              key={k}
                              className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                            >
                              {k}: {v}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1 text-[11px]">
                        {r.isSpeeder && (
                          <span className="rounded bg-amber-100 px-2 py-0.5 font-semibold text-amber-800">Speeder</span>
                        )}
                        {r.failedAttentionChecks > 0 && (
                          <span className="rounded bg-red-100 px-2 py-0.5 font-semibold text-red-800">
                            Failed {r.failedAttentionChecks} attn
                          </span>
                        )}
                        {r.screenedOut && (
                          <span className="rounded bg-slate-200 px-2 py-0.5 font-semibold text-slate-700">Screened out</span>
                        )}
                        {!r.isSpeeder && r.failedAttentionChecks === 0 && !r.screenedOut && (
                          <span className="text-emerald-600 font-medium">OK</span>
                        )}
                      </div>
                    </td>
                    {survey.isOwner && (
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(r.id)}
                          disabled={deletingId === r.id}
                          aria-label={`Delete response ${r.id}`}
                          className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50 dark:hover:bg-red-950/30"
                        >
                          <Trash2 className="h-3.5 w-3.5" /> Remove
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === "summary" && survey.questions.map((q, idx) => {
        const stats = getQuestionStats(q);
        const isExpanded = activeQuestion === q.id;

        return (
          <div
            key={q.id}
            className="rounded-2xl border border-slate-200 bg-white overflow-hidden dark:bg-slate-900 dark:border-slate-700"
          >
            <button
              onClick={() => setActiveQuestion(isExpanded ? null : q.id)}
              className="flex w-full items-center justify-between p-6 text-left hover:bg-slate-50 dark:hover:bg-slate-700 transition"
            >
              <div className="min-w-0">
                <span className="text-xs font-semibold text-blue-600 dark:text-blue-400">
                  Q{idx + 1} • {q.type.replace(/_/g, " ").toLowerCase()}
                </span>
                <h3 className="wrap-break-word whitespace-pre-wrap text-sm font-semibold text-slate-800 mt-1 dark:text-white">
                  {q.title}
                  {q.archivedAt ? " (archived)" : ""}
                </h3>
                <p className="text-xs text-slate-400 mt-1 dark:text-slate-300">
                  {stats.total} response{stats.total !== 1 ? "s" : ""}
                  {"numericStats" in stats && stats.numericStats && (
                    <>
                      {` • Mean: ${stats.numericStats.mean}`}
                      {` • Median: ${stats.numericStats.median}`}
                      {` • SD: ${stats.numericStats.sd}`}
                    </>
                  )}
                  {"cronbachAlpha" in stats && stats.cronbachAlpha !== null && (
                    <>{` • Cronbach’s α: ${stats.cronbachAlpha}`}</>
                  )}
                </p>
              </div>
              <ChevronDown
                className={`h-5 w-5 text-slate-400 transition-transform ${
                  isExpanded ? "rotate-180" : ""
                }`}
              />
            </button>

            {isExpanded && (
              <div className="border-t border-slate-100 p-6 dark:border-slate-700">
                {"rows" in stats && stats.rows && (
                  <div className="space-y-4">
                    {stats.rows.map((row) => (
                      <div key={row.label}>
                        <p className="mb-1 wrap-break-word text-sm font-semibold text-slate-700 dark:text-slate-300">
                          {row.label}
                        </p>
                        <div className="space-y-1">
                          {Object.entries(row.counts).map(([col, count]) => {
                            const pct =
                              row.answered > 0
                                ? ((count / row.answered) * 100).toFixed(0)
                                : "0";
                            return (
                              <div key={col} className="space-y-1">
                                <div className="flex items-center justify-between text-xs">
                                  <span className="text-slate-600 dark:text-slate-300">
                                    {col}
                                  </span>
                                  <span className="text-slate-500 dark:text-slate-400">
                                    {count} ({pct}%)
                                  </span>
                                </div>
                                <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-700">
                                  <div
                                    className="h-1.5 rounded-full bg-indigo-500 transition-all"
                                    style={{ width: `${pct}%` }}
                                  />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {"counts" in stats && stats.counts && (
                  <div className="space-y-2">
                    {Object.entries(stats.counts).map(([option, count]) => {
                      const pct =
                        stats.total > 0
                          ? ((count / stats.total) * 100).toFixed(0)
                          : "0";
                      return (
                        <div key={option} className="min-w-0 space-y-1">
                          <div className="flex items-center justify-between gap-3 text-sm">
                            <span className="wrap-break-word font-medium text-slate-700 dark:text-slate-300">
                              {option}
                            </span>
                            <span className="text-slate-500 dark:text-slate-400">
                              {count} ({pct}%)
                            </span>
                          </div>
                          <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-700">
                            <div
                              className="h-2 rounded-full bg-blue-500 transition-all"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {"distribution" in stats && stats.distribution && (
                  <div className="space-y-2">
                    {Object.entries(stats.distribution)
                      .sort(([a], [b]) => Number(a) - Number(b))
                      .map(([value, count]) => {
                        const pct =
                          stats.total > 0
                            ? ((count / stats.total) * 100).toFixed(0)
                            : "0";
                        return (
                          <div key={value} className="space-y-1">
                            <div className="flex items-center justify-between text-sm">
                              <span className="font-medium text-slate-700 dark:text-slate-300">
                                {value} {count > 1 ? "stars" : "star"}
                              </span>
                              <span className="text-slate-500 dark:text-slate-400">
                                {count} ({pct}%)
                              </span>
                            </div>
                            <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-700">
                              <div
                                className="h-2 rounded-full bg-amber-400 transition-all"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                  </div>
                )}

                {"answers" in stats && stats.answers && (
                  <div className="space-y-2">
                    {stats.answers.length > 0 ? (
                      stats.answers.map((answer, i: number) => {
                        const text =
                          typeof answer === "string" ? answer : String(answer);
                        return (
                          <div
                            key={i}
                            className="wrap-break-word rounded-lg bg-slate-50 p-3 text-sm text-slate-700 dark:bg-slate-700 dark:text-slate-300"
                          >
                            {text}
                          </div>
                        );
                      })
                    ) : (
                      <p className="text-sm text-slate-400 italic">
                        No text responses yet.
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}

      <ConfirmationModal
        isOpen={confirmDeleteId !== null}
        onClose={() => setConfirmDeleteId(null)}
        onConfirm={() => {
          if (confirmDeleteId) void handleDeleteResponse(confirmDeleteId);
        }}
        title="Delete Response"
        message="Are you sure you want to permanently delete this response? This action cannot be undone and summary statistics will be recalculated."
        isConfirming={confirmDeleteId !== null && deletingId === confirmDeleteId}
      />
    </div>
  );
}
