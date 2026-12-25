"use client";

import { forwardRef, useEffect, useMemo, useRef, useState } from "react";
import { Activity, Calculator, Download, Plus, Trash2 } from "lucide-react";
import { saveMetaAnalysisAction } from "@/app/actions/synth";
import {
  computeBinaryEffect,
  computeFishersZ,
  computeHedgesG,
  formatPValue,
  runLeaveOneOut,
  runMetaAnalysis,
  type MetaStudyInput,
} from "@/lib/synth/meta-analysis";
import { Select } from "@/components/ui/Select";
import { exportPublicationSvg } from "./clientExports";
import type { WorkspaceProjectDTO } from "./workspaceTypes";

type CalcMode = "hedges" | "or" | "rr" | "cor";

interface GradeRow {
  id: string;
  outcome: string;
  studies: string;
  riskOfBias: "None" | "Serious" | "Very Serious";
  inconsistency: "None" | "Serious" | "Very Serious";
  indirectness: "None" | "Serious" | "Very Serious";
  imprecision: "None" | "Serious" | "Very Serious";
  certainty: "HIGH" | "MODERATE" | "LOW" | "VERY_LOW";
}

const GRADE_CERTAINTY_STYLE: Record<GradeRow["certainty"], { label: string; cls: string }> = {
  HIGH: { label: "⊕⊕⊕⊕ High", cls: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" },
  MODERATE: { label: "⊕⊕⊕◯ Moderate", cls: "bg-sky-500/15 text-sky-700 dark:text-sky-300" },
  LOW: { label: "⊕⊕◯◯ Low", cls: "bg-amber-500/15 text-amber-800 dark:text-amber-300" },
  VERY_LOW: { label: "⊕◯◯◯ Very Low", cls: "bg-rose-500/15 text-rose-700 dark:text-rose-300" },
};

export function SynthesisTab({ project }: { project: WorkspaceProjectDTO }) {
  const storageKey = `scholarsynth_meta_${project.id}`;
  const [rows, setRows] = useState<MetaStudyInput[]>([]);
  const [gradeRows, setGradeRows] = useState<GradeRow[]>([]);
  const [model, setModel] = useState<"random" | "fixed">("random");
  const [showCalc, setShowCalc] = useState(false);
  const [calcMode, setCalcMode] = useState<CalcMode>("hedges");
  const [calcLabel, setCalcLabel] = useState("");
  const [calcVals, setCalcVals] = useState<Record<string, string>>({});
  const forestRef = useRef<SVGSVGElement | null>(null);
  const funnelRef = useRef<SVGSVGElement | null>(null);
  const gapMapRef = useRef<SVGSVGElement | null>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const scheduleDbSave = (
    nextRows: MetaStudyInput[],
    nextModel: "random" | "fixed",
    nextGradeRows: GradeRow[] = gradeRows,
  ) => {
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      void saveMetaAnalysisAction({
        projectId: project.id,
        model: nextModel,
        rows: nextRows.map((r) => ({
          id: r.id,
          label: r.label,
          effect: Number.isFinite(r.effect) ? r.effect : null,
          standardError: Number.isFinite(r.standardError) ? r.standardError : null,
        })),
        gradeRows: nextGradeRows,
      });
    }, 600);
  };

  useEffect(() => {
    const dbState = project.metaAnalysisJson as {
      model?: "random" | "fixed";
      rows?: Array<{ id: string; label: string; effect: number | null; standardError: number | null }>;
      gradeRows?: GradeRow[];
    } | null | undefined;
    if (dbState && Array.isArray(dbState.rows)) {
      if (dbState.model === "fixed" || dbState.model === "random") {
        setModel(dbState.model);
      }
      setRows(
        dbState.rows.map((r) => ({
          id: r.id,
          label: r.label,
          effect: r.effect === null ? NaN : r.effect,
          standardError: r.standardError === null ? NaN : r.standardError,
        })),
      );
      if (Array.isArray(dbState.gradeRows)) {
        setGradeRows(dbState.gradeRows);
      }
      return;
    }
    try {
      const saved = window.localStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          setRows(parsed);
          return;
        }
      }
    } catch {
      // ignore
    }
    const seeded = project.papers
      .filter((p) => p.stage === "INCLUDED" && p.finalStatus === "INCLUDED")
      .slice(0, 8)
      .map((p) => {
        const firstAuthor = Array.isArray(p.work.authorsJson)
          ? String(p.work.authorsJson[0] ?? "Study").split(/\s+/).pop()
          : "Study";
        return {
          id: p.id,
          label: `${firstAuthor} (${p.work.publicationYear ?? "n.d."})`,
          effect: NaN,
          standardError: NaN,
        };
      });
    setRows(seeded);
  }, [project.metaAnalysisJson, project.papers, storageKey]);

  const updateRows = (next: MetaStudyInput[]) => {
    setRows(next);
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // ignore
    }
    scheduleDbSave(next, model);
  };

  const result = useMemo(() => runMetaAnalysis(rows), [rows]);
  const leaveOneOut = useMemo(
    () => (result ? runLeaveOneOut(result.studies, model) : []),
    [result, model],
  );
  const pooled = result ? result[model] : null;

  const num = (key: string) => {
    const raw = calcVals[key];
    return raw === undefined || raw.trim() === "" ? NaN : Number(raw);
  };

  const calcPreview = useMemo(() => {
    if (calcMode === "hedges") {
      return computeHedgesG({
        mean1: num("m1"),
        sd1: num("sd1"),
        n1: num("n1"),
        mean2: num("m2"),
        sd2: num("sd2"),
        n2: num("n2"),
      });
    }
    if (calcMode === "or" || calcMode === "rr") {
      return computeBinaryEffect({
        events1: num("e1"),
        total1: num("t1"),
        events2: num("e2"),
        total2: num("t2"),
        type: calcMode,
      });
    }
    return computeFishersZ({ r: num("r"), n: num("n") });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [calcMode, calcVals]);

  const downloadSvg = (svg: SVGSVGElement | null, filename: string) => {
    exportPublicationSvg(svg, filename);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 rounded-3xl border border-slate-200/80 bg-white/90 p-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-900/85">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-bold text-slate-950 sm:text-base dark:text-white">
            <Activity className="h-4 w-4 text-sky-600" />
            Quantitative Meta-Analysis Studio (100% Browser-Side)
          </h2>
          <p className="text-xs text-slate-500 sm:text-sm">
            Enter effect size (SMD, Hedges&apos; g, log OR, log RR, or Fisher&apos;s z) and standard error per study to generate Forest &amp; Funnel plots, I², Q, Egger&apos;s test, and Leave-One-Out sensitivity.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl bg-slate-100 p-1 text-xs font-semibold dark:bg-slate-800">
            <button
              type="button"
              onClick={() => {
                setModel("random");
                scheduleDbSave(rows, "random");
              }}
              className={`rounded-lg px-3 py-1 ${model === "random" ? "bg-white text-slate-950 shadow-sm dark:bg-sky-600 dark:text-white" : "text-slate-600 dark:text-slate-300"}`}
            >
              Random (DL)
            </button>
            <button
              type="button"
              onClick={() => {
                setModel("fixed");
                scheduleDbSave(rows, "fixed");
              }}
              className={`rounded-lg px-3 py-1 ${model === "fixed" ? "bg-white text-slate-950 shadow-sm dark:bg-sky-600 dark:text-white" : "text-slate-600 dark:text-slate-300"}`}
            >
              Fixed (IV)
            </button>
          </div>
          <button
            type="button"
            onClick={() => setShowCalc((v) => !v)}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Calculator className="h-3.5 w-3.5" /> Effect Size Calc
          </button>
          <button
            type="button"
            onClick={() =>
              updateRows([
                ...rows,
                { id: `custom_${Date.now()}`, label: `Study ${rows.length + 1}`, effect: 0, standardError: 0.2 },
              ])
            }
            className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-sky-600 dark:hover:bg-sky-500"
          >
            <Plus className="h-3.5 w-3.5" /> Add Study Row
          </button>
        </div>
      </div>

      {/* Inline Raw-Stats Effect Size Calculator */}
      {showCalc && (
        <div className="space-y-3 rounded-3xl border border-sky-500/30 bg-sky-500/5 p-4 dark:bg-sky-950/20">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-sky-700 dark:text-sky-300">
              Raw-Stats Effect Size Calculator
            </h3>
            <div className="flex flex-wrap gap-1">
              {([
                ["hedges", "Mean / SD / N → Hedges' g"],
                ["or", "2×2 → log OR"],
                ["rr", "2×2 → log RR"],
                ["cor", "r / N → Fisher's z"],
              ] as Array<[CalcMode, string]>).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => {
                    setCalcMode(mode);
                    setCalcVals({});
                  }}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                    calcMode === mode
                      ? "bg-sky-600 text-white"
                      : "bg-white text-slate-700 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
            <input
              type="text"
              value={calcLabel}
              onChange={(e) => setCalcLabel(e.target.value)}
              placeholder="Study label"
              className="sb-input col-span-2 py-1.5! text-xs! sm:col-span-1"
            />
            {calcMode === "hedges" &&
              ([
                ["m1", "Mean 1"],
                ["sd1", "SD 1"],
                ["n1", "N 1"],
                ["m2", "Mean 2"],
                ["sd2", "SD 2"],
                ["n2", "N 2"],
              ] as const).map(([key, ph]) => (
                <input
                  key={key}
                  type="number"
                  step="any"
                  value={calcVals[key] ?? ""}
                  onChange={(e) => setCalcVals((prev) => ({ ...prev, [key]: e.target.value }))}
                  placeholder={ph}
                  className="sb-input py-1.5! text-xs!"
                />
              ))}
            {(calcMode === "or" || calcMode === "rr") &&
              ([
                ["e1", "Events 1"],
                ["t1", "Total 1"],
                ["e2", "Events 2"],
                ["t2", "Total 2"],
              ] as const).map(([key, ph]) => (
                <input
                  key={key}
                  type="number"
                  step="1"
                  min="0"
                  value={calcVals[key] ?? ""}
                  onChange={(e) => setCalcVals((prev) => ({ ...prev, [key]: e.target.value }))}
                  placeholder={ph}
                  className="sb-input py-1.5! text-xs!"
                />
              ))}
            {calcMode === "cor" &&
              ([
                ["r", "Pearson r (-1..1)"],
                ["n", "Sample N (≥4)"],
              ] as const).map(([key, ph]) => (
                <input
                  key={key}
                  type="number"
                  step="any"
                  value={calcVals[key] ?? ""}
                  onChange={(e) => setCalcVals((prev) => ({ ...prev, [key]: e.target.value }))}
                  placeholder={ph}
                  className="sb-input py-1.5! text-xs!"
                />
              ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-mono text-slate-700 dark:text-slate-200">
              {calcPreview
                ? `${calcPreview.metric}: ${calcPreview.effect} (SE = ${calcPreview.standardError})`
                : "Enter valid statistics above to compute effect size & SE."}
            </span>
            <button
              type="button"
              disabled={!calcPreview}
              onClick={() => {
                if (!calcPreview) return;
                updateRows([
                  ...rows,
                  {
                    id: `calc_${Date.now()}`,
                    label: calcLabel.trim() || `Study ${rows.length + 1}`,
                    effect: calcPreview.effect,
                    standardError: calcPreview.standardError,
                  },
                ]);
                setCalcLabel("");
                setCalcVals({});
              }}
              className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-500 disabled:opacity-45"
            >
              <Plus className="h-3.5 w-3.5" /> Add to Pooling Table
            </button>
          </div>
        </div>
      )}

      {/* Effect-Size Input Table */}
      <div className="overflow-x-auto rounded-3xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
        <table className="w-full min-w-130 text-left text-xs sm:text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-slate-600 dark:border-slate-800 dark:text-slate-400">
              <th className="p-2">Study Label</th>
              <th className="p-2">Effect Size</th>
              <th className="p-2">Standard Error (SE)</th>
              <th className="p-2">Weight ({model === "random" ? "RE" : "FE"})</th>
              <th className="p-2" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {rows.map((row, idx) => {
              const computed = result?.studies.find((s) => s.id === row.id);
              return (
                <tr key={row.id}>
                  <td className="p-2">
                    <input
                      type="text"
                      value={row.label}
                      onChange={(e) => {
                        const next = [...rows];
                        next[idx] = { ...row, label: e.target.value };
                        updateRows(next);
                      }}
                      className="sb-input py-1! text-xs!"
                    />
                  </td>
                  <td className="p-2">
                    <input
                      type="number"
                      step="0.01"
                      value={Number.isFinite(row.effect) ? row.effect : ""}
                      onChange={(e) => {
                        const next = [...rows];
                        next[idx] = { ...row, effect: e.target.value === "" ? NaN : Number(e.target.value) };
                        updateRows(next);
                      }}
                      placeholder="e.g. 0.42"
                      className="sb-input w-28! py-1! text-xs!"
                    />
                  </td>
                  <td className="p-2">
                    <input
                      type="number"
                      step="0.01"
                      min="0.001"
                      value={Number.isFinite(row.standardError) ? row.standardError : ""}
                      onChange={(e) => {
                        const next = [...rows];
                        next[idx] = { ...row, standardError: e.target.value === "" ? NaN : Number(e.target.value) };
                        updateRows(next);
                      }}
                      placeholder="e.g. 0.12"
                      className="sb-input w-28! py-1! text-xs!"
                    />
                  </td>
                  <td className="p-2 font-mono text-xs text-slate-600 dark:text-slate-300">
                    {computed
                      ? `${model === "random" ? computed.weightRandomPct : computed.weightFixedPct}%`
                      : "—"}
                  </td>
                  <td className="p-2 text-right">
                    <button
                      type="button"
                      onClick={() => updateRows(rows.filter((r) => r.id !== row.id))}
                      aria-label={`Remove ${row.label}`}
                      className="text-slate-400 hover:text-rose-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {!result || !pooled ? (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white/60 p-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900/60">
          Enter valid effect size and positive SE for at least <strong>2 studies</strong> above to compute pooled estimates, Forest Plot, and Funnel Plot.
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-xs text-slate-500">Pooled Effect ({model})</div>
              <div className="text-lg font-bold text-slate-950 dark:text-white">{pooled.effect}</div>
              <div className="text-[11px] text-slate-500">95% CI [{pooled.ciLow}, {pooled.ciHigh}]</div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-xs text-slate-500">Significance</div>
              <div className="text-lg font-bold text-sky-600 dark:text-sky-400">
                {formatPValue(pooled.pValue)}
              </div>
              <div className="text-[11px] text-slate-500">z = {pooled.zScore}</div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-xs text-slate-500">Heterogeneity</div>
              <div className="text-lg font-bold text-amber-600 dark:text-amber-400">I² = {result.iSquared}%</div>
              <div className="text-[11px] text-slate-500">Q = {result.cochransQ} (df={result.df}), τ²={result.tauSquared}</div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-xs text-slate-500">Egger&apos;s Asymmetry</div>
              <div className="text-lg font-bold text-slate-950 dark:text-white">
                {result.eggerPValue !== null ? formatPValue(result.eggerPValue) : "≥3 studies"}
              </div>
              <div className="text-[11px] text-slate-500">
                {result.eggerIntercept !== null ? `Intercept: ${result.eggerIntercept}` : "Need 3+ studies"}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {/* Forest Plot */}
            <div className="space-y-2 rounded-3xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                  Forest Plot ({model === "random" ? "Random Effects" : "Fixed Effects"})
                </h3>
                <button
                  type="button"
                  onClick={() => downloadSvg(forestRef.current, "forest-plot.svg")}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2 py-1 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200"
                >
                  <Download className="h-3 w-3" /> SVG
                </button>
              </div>
              <ForestPlotSvg ref={forestRef} studies={result.studies} pooled={pooled} model={model} />
            </div>

            {/* Funnel Plot */}
            <div className="space-y-2 rounded-3xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                  Funnel Plot (Publication Bias Check)
                </h3>
                <button
                  type="button"
                  onClick={() => downloadSvg(funnelRef.current, "funnel-plot.svg")}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2 py-1 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200"
                >
                  <Download className="h-3 w-3" /> SVG
                </button>
              </div>
              <FunnelPlotSvg ref={funnelRef} studies={result.studies} pooledEffect={pooled.effect} />
            </div>
          </div>

          {leaveOneOut.length > 0 && (
            <div className="rounded-3xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                Leave-One-Out Sensitivity Analysis
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
                      <th className="py-1.5">Omitted Study</th>
                      <th className="py-1.5">Pooled Effect</th>
                      <th className="py-1.5">95% CI</th>
                      <th className="py-1.5">I²</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {leaveOneOut.map((item) => (
                      <tr key={item.omittedLabel}>
                        <td className="py-1.5 font-medium text-slate-800 dark:text-slate-200">{item.omittedLabel}</td>
                        <td className="py-1.5 font-mono">{item.effect}</td>
                        <td className="py-1.5 font-mono">[{item.ciLow}, {item.ciHigh}]</td>
                        <td className="py-1.5 font-mono">{item.iSquared}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {/* GRADE Summary of Findings (Qualitative & Quantitative Certainty) */}
      <div className="space-y-3 rounded-3xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
              GRADE Summary of Findings (Certainty of Evidence)
            </h3>
            <p className="text-xs text-slate-500">
              Rate overall evidence certainty across outcomes for scoping, qualitative, and quantitative reviews. Auto-saved to project.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              const next: GradeRow[] = [
                ...gradeRows,
                {
                  id: `grade_${Date.now()}`,
                  outcome: `Outcome ${gradeRows.length + 1}`,
                  studies: String(
                    project.papers.filter((p) => p.stage === "INCLUDED" && p.finalStatus === "INCLUDED").length,
                  ),
                  riskOfBias: "None",
                  inconsistency: "None",
                  indirectness: "None",
                  imprecision: "None",
                  certainty: "MODERATE",
                },
              ];
              setGradeRows(next);
              scheduleDbSave(rows, model, next);
            }}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
          >
            <Plus className="h-3.5 w-3.5" /> Add Outcome
          </button>
        </div>

        {gradeRows.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-170 text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
                  <th className="p-1.5">Outcome</th>
                  <th className="p-1.5 w-20">Studies</th>
                  <th className="p-1.5">Risk of Bias</th>
                  <th className="p-1.5">Inconsistency</th>
                  <th className="p-1.5">Imprecision</th>
                  <th className="p-1.5">Certainty</th>
                  <th className="p-1.5 w-8" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {gradeRows.map((g, idx) => {
                  const updateGrade = (patch: Partial<GradeRow>) => {
                    const next = [...gradeRows];
                    next[idx] = { ...g, ...patch };
                    setGradeRows(next);
                    scheduleDbSave(rows, model, next);
                  };
                  return (
                    <tr key={g.id}>
                      <td className="p-1.5">
                        <input
                          type="text"
                          value={g.outcome}
                          onChange={(e) => updateGrade({ outcome: e.target.value })}
                          className="sb-input py-1! text-xs!"
                        />
                      </td>
                      <td className="p-1.5">
                        <input
                          type="text"
                          value={g.studies}
                          onChange={(e) => updateGrade({ studies: e.target.value })}
                          className="sb-input w-16! py-1! text-xs!"
                        />
                      </td>
                      <td className="p-1.5">
                        <Select
                          value={g.riskOfBias}
                          onChange={(e) => updateGrade({ riskOfBias: e.target.value as GradeRow["riskOfBias"] })}
                          className="py-1! text-xs!"
                        >
                          <option value="None">None</option>
                          <option value="Serious">Serious</option>
                          <option value="Very Serious">Very Serious</option>
                        </Select>
                      </td>
                      <td className="p-1.5">
                        <Select
                          value={g.inconsistency}
                          onChange={(e) => updateGrade({ inconsistency: e.target.value as GradeRow["inconsistency"] })}
                          className="py-1! text-xs!"
                        >
                          <option value="None">None</option>
                          <option value="Serious">Serious</option>
                          <option value="Very Serious">Very Serious</option>
                        </Select>
                      </td>
                      <td className="p-1.5">
                        <Select
                          value={g.imprecision}
                          onChange={(e) => updateGrade({ imprecision: e.target.value as GradeRow["imprecision"] })}
                          className="py-1! text-xs!"
                        >
                          <option value="None">None</option>
                          <option value="Serious">Serious</option>
                          <option value="Very Serious">Very Serious</option>
                        </Select>
                      </td>
                      <td className="p-1.5">
                        <Select
                          value={g.certainty}
                          onChange={(e) => updateGrade({ certainty: e.target.value as GradeRow["certainty"] })}
                          className={`py-1! text-xs! font-semibold ${GRADE_CERTAINTY_STYLE[g.certainty].cls}`}
                        >
                          {(Object.keys(GRADE_CERTAINTY_STYLE) as GradeRow["certainty"][]).map((k) => (
                            <option key={k} value={k}>
                              {GRADE_CERTAINTY_STYLE[k].label}
                            </option>
                          ))}
                        </Select>
                      </td>
                      <td className="p-1.5 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            const next = gradeRows.filter((item) => item.id !== g.id);
                            setGradeRows(next);
                            scheduleDbSave(rows, model, next);
                          }}
                          aria-label={`Remove ${g.outcome}`}
                          className="text-slate-400 hover:text-rose-500"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 2D Evidence Gap Map (Publication Year × Journal Quality Tier) */}
      <div className="space-y-2 rounded-3xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
              2D Evidence Gap Map (Included Corpus)
            </h3>
            <p className="text-xs text-slate-500">
              Bubble size shows study concentration by publication year and journal tier — empty intersections highlight research gaps.
            </p>
          </div>
          <button
            type="button"
            onClick={() => downloadSvg(gapMapRef.current, "evidence-gap-map.svg")}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2 py-1 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200"
          >
            <Download className="h-3 w-3" /> SVG
          </button>
        </div>
        <EvidenceGapMapSvg ref={gapMapRef} papers={project.papers} />
      </div>
    </div>
  );
}

const EvidenceGapMapSvg = forwardRef<
  SVGSVGElement,
  { papers: WorkspaceProjectDTO["papers"] }
>(function EvidenceGapMapSvg({ papers }, ref) {
  const included = papers.filter((p) => p.stage === "INCLUDED" && p.finalStatus === "INCLUDED");
  const tiers = ["A* / Q1 / WoS", "A / B / Q2", "Other / Unranked"];
  const years = Array.from(
    new Set(included.map((p) => p.work.publicationYear).filter((y): y is number => Boolean(y))),
  )
    .toSorted((a, b) => a - b)
    .slice(-8);

  if (included.length === 0 || years.length === 0) {
    return (
      <p className="py-6 text-center text-xs text-slate-500">
        Include dated studies in <strong>2. Screening</strong> to plot the Evidence Gap Map.
      </p>
    );
  }

  const bucketTier = (p: WorkspaceProjectDTO["papers"][number]) => {
    if (
      p.work.abdcSnapshot === "A_STAR" ||
      p.work.scopusSnapshot === "Q1" ||
      (p.work.wosSnapshot && p.work.wosSnapshot !== "NONE")
    ) {
      return 0;
    }
    if (
      p.work.abdcSnapshot === "A" ||
      p.work.abdcSnapshot === "B" ||
      p.work.scopusSnapshot === "Q2"
    ) {
      return 1;
    }
    return 2;
  };

  const counts = new Map<string, number>();
  let maxCount = 1;
  for (const p of included) {
    if (!p.work.publicationYear) continue;
    const ti = bucketTier(p);
    const key = `${ti}:${p.work.publicationYear}`;
    const c = (counts.get(key) ?? 0) + 1;
    counts.set(key, c);
    if (c > maxCount) maxCount = c;
  }

  const left = 135;
  const colW = Math.max(54, Math.min(82, 460 / years.length));
  const rowH = 44;
  const width = left + years.length * colW + 24;
  const height = 48 + tiers.length * rowH;

  return (
    <div className="overflow-x-auto">
      <svg ref={ref} viewBox={`0 0 ${width} ${height}`} className="w-full min-w-120" role="img" aria-label="Evidence gap map">
        {tiers.map((tierLabel, ti) => {
          const y = 24 + ti * rowH;
          return (
            <g key={tierLabel}>
              <line
                x1={left}
                y1={y + rowH / 2}
                x2={width - 16}
                y2={y + rowH / 2}
                data-export-stroke="#e2e8f0"
                className="stroke-slate-200 dark:stroke-slate-800"
              />
              <text
                x={left - 10}
                y={y + rowH / 2 + 4}
                textAnchor="end"
                fontSize="11"
                data-export-fill="#334155"
                className="fill-slate-700 dark:fill-slate-200"
              >
                {tierLabel}
              </text>
              {years.map((yr, yi) => {
                const cx = left + yi * colW + colW / 2;
                const cy = y + rowH / 2;
                const count = counts.get(`${ti}:${yr}`) ?? 0;
                const r = count > 0 ? 7 + Math.sqrt(count / maxCount) * 12 : 0;
                return (
                  <g key={`${ti}-${yr}`}>
                    {count > 0 ? (
                      <>
                        <circle cx={cx} cy={cy} r={r} fill={ti === 0 ? "#0284c7" : ti === 1 ? "#10b981" : "#94a3b8"} opacity="0.88" />
                        <text x={cx} y={cy + 3.5} textAnchor="middle" fontSize="10" fontWeight="700" fill="#ffffff">
                          {count}
                        </text>
                      </>
                    ) : (
                      <circle cx={cx} cy={cy} r="2.5" data-export-fill="#cbd5e1" className="fill-slate-300 dark:fill-slate-700" />
                    )}
                  </g>
                );
              })}
            </g>
          );
        })}
        {years.map((yr, yi) => (
          <text
            key={yr}
            x={left + yi * colW + colW / 2}
            y={height - 10}
            textAnchor="middle"
            fontSize="11"
            data-export-fill="#475569"
            className="fill-slate-600 dark:fill-slate-300"
          >
            {yr}
          </text>
        ))}
      </svg>
    </div>
  );
});

const ForestPlotSvg = forwardRef<
  SVGSVGElement,
  {
    studies: ReturnType<typeof runMetaAnalysis> extends infer R ? (R extends { studies: infer S } ? S : never) : never;
    pooled: { effect: number; ciLow: number; ciHigh: number };
    model: "fixed" | "random";
  }
>(function ForestPlotSvg({ studies, pooled, model }, ref) {
  const minVal = Math.min(0, pooled.ciLow, ...studies.map((s) => s.ciLow));
  const maxVal = Math.max(0, pooled.ciHigh, ...studies.map((s) => s.ciHigh));
  const pad = Math.max(0.1, (maxVal - minVal) * 0.12);
  const lo = minVal - pad;
  const hi = maxVal + pad;
  const plotLeft = 175;
  const plotWidth = 260;
  const toX = (v: number) => plotLeft + ((v - lo) / (hi - lo)) * plotWidth;
  const height = 74 + studies.length * 26;

  return (
    <svg ref={ref} viewBox={`0 0 560 ${height}`} className="w-full" role="img" aria-label="Forest plot">
      <line
        x1={toX(0)}
        y1="16"
        x2={toX(0)}
        y2={height - 30}
        data-export-stroke="#94a3b8"
        className="stroke-slate-400 dark:stroke-slate-500"
        strokeDasharray="3 3"
      />
      {studies.map((s, idx) => {
        const y = 28 + idx * 26;
        const wPct = model === "random" ? s.weightRandomPct : s.weightFixedPct;
        const boxSize = Math.max(5, Math.min(13, 4 + wPct * 0.16));
        return (
          <g key={s.id}>
            <text
              x="6"
              y={y + 4}
              fontSize="11"
              data-export-fill="#334155"
              className="fill-slate-700 dark:fill-slate-200"
            >
              {s.label.slice(0, 24)}
            </text>
            <line
              x1={toX(s.ciLow)}
              y1={y}
              x2={toX(s.ciHigh)}
              y2={y}
              data-export-stroke="#0f172a"
              className="stroke-slate-900 dark:stroke-slate-100"
              strokeWidth="1.5"
            />
            <rect
              x={toX(s.effect) - boxSize / 2}
              y={y - boxSize / 2}
              width={boxSize}
              height={boxSize}
              fill="#0284c7"
            />
            <text
              x="446"
              y={y + 4}
              fontSize="10"
              data-export-fill="#475569"
              className="fill-slate-600 dark:fill-slate-300"
            >
              {s.effect.toFixed(2)} [{s.ciLow.toFixed(2)}, {s.ciHigh.toFixed(2)}]
            </text>
          </g>
        );
      })}
      {/* Pooled Diamond */}
      {(() => {
        const py = 36 + studies.length * 26;
        const pts = `${toX(pooled.ciLow)},${py} ${toX(pooled.effect)},${py - 7} ${toX(pooled.ciHigh)},${py} ${toX(pooled.effect)},${py + 7}`;
        return (
          <g>
            <line
              x1="6"
              y1={py - 16}
              x2="552"
              y2={py - 16}
              data-export-stroke="#cbd5e1"
              className="stroke-slate-300 dark:stroke-slate-700"
            />
            <text
              x="6"
              y={py + 4}
              fontSize="11"
              fontWeight="700"
              data-export-fill="#0f172a"
              className="fill-slate-900 dark:fill-white"
            >
              Pooled ({model})
            </text>
            <polygon points={pts} fill="#16a34a" />
            <text
              x="446"
              y={py + 4}
              fontSize="10"
              fontWeight="700"
              data-export-fill="#0f172a"
              className="fill-slate-900 dark:fill-white"
            >
              {pooled.effect.toFixed(2)} [{pooled.ciLow.toFixed(2)}, {pooled.ciHigh.toFixed(2)}]
            </text>
          </g>
        );
      })()}
    </svg>
  );
});

const FunnelPlotSvg = forwardRef<
  SVGSVGElement,
  {
    studies: Array<{ id: string; effect: number; standardError: number }>;
    pooledEffect: number;
  }
>(function FunnelPlotSvg({ studies, pooledEffect }, ref) {
  const maxSe = Math.max(0.1, ...studies.map((s) => s.standardError)) * 1.15;
  const maxAbsDev = Math.max(
    1.96 * maxSe,
    ...studies.map((s) => Math.abs(s.effect - pooledEffect)),
  ) * 1.15;
  const left = 48;
  const top = 16;
  const width = 460;
  const height = 210;
  const toX = (e: number) => left + ((e - (pooledEffect - maxAbsDev)) / (2 * maxAbsDev)) * width;
  const toY = (se: number) => top + (se / maxSe) * height;

  return (
    <svg ref={ref} viewBox="0 0 540 260" className="w-full" role="img" aria-label="Funnel plot">
      <polygon
        points={`${toX(pooledEffect)},${top} ${toX(pooledEffect - 1.96 * maxSe)},${top + height} ${toX(pooledEffect + 1.96 * maxSe)},${top + height}`}
        data-export-fill="#f1f5f9"
        data-export-stroke="#cbd5e1"
        className="fill-slate-200/60 stroke-slate-300 dark:fill-slate-800/60 dark:stroke-slate-600"
        strokeDasharray="3 3"
      />
      <line x1={toX(pooledEffect)} y1={top} x2={toX(pooledEffect)} y2={top + height} stroke="#0284c7" strokeDasharray="4 2" />
      <line
        x1={left}
        y1={top + height}
        x2={left + width}
        y2={top + height}
        data-export-stroke="#64748b"
        className="stroke-slate-500 dark:stroke-slate-400"
      />
      <line
        x1={left}
        y1={top}
        x2={left}
        y2={top + height}
        data-export-stroke="#64748b"
        className="stroke-slate-500 dark:stroke-slate-400"
      />
      {studies.map((s) => (
        <circle
          key={s.id}
          cx={toX(s.effect)}
          cy={toY(s.standardError)}
          r="4.5"
          data-export-fill="#0f172a"
          className="fill-slate-900 dark:fill-sky-300"
          opacity="0.88"
        />
      ))}
      <text
        x={left + width / 2}
        y="248"
        textAnchor="middle"
        fontSize="11"
        data-export-fill="#475569"
        className="fill-slate-600 dark:fill-slate-300"
      >
        Effect Size (pooled = {pooledEffect.toFixed(2)})
      </text>
      <text
        x="14"
        y={top + height / 2}
        textAnchor="middle"
        transform={`rotate(-90 14 ${top + height / 2})`}
        fontSize="11"
        data-export-fill="#475569"
        className="fill-slate-600 dark:fill-slate-300"
      >
        Standard Error
      </text>
    </svg>
  );
});
