"use client";

import { forwardRef, useEffect, useMemo, useRef, useState } from "react";
import { Activity, Download, Plus, Trash2 } from "lucide-react";
import {
  runLeaveOneOut,
  runMetaAnalysis,
  type MetaStudyInput,
} from "@/lib/synth/meta-analysis";
import { triggerBlobDownload } from "./clientExports";
import type { WorkspaceProjectDTO } from "./workspaceTypes";

export function SynthesisTab({ project }: { project: WorkspaceProjectDTO }) {
  const storageKey = `scholarsynth_meta_${project.id}`;
  const [rows, setRows] = useState<MetaStudyInput[]>([]);
  const [model, setModel] = useState<"random" | "fixed">("random");
  const forestRef = useRef<SVGSVGElement | null>(null);
  const funnelRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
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
  }, [project.papers, storageKey]);

  const updateRows = (next: MetaStudyInput[]) => {
    setRows(next);
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const result = useMemo(() => runMetaAnalysis(rows), [rows]);
  const leaveOneOut = useMemo(
    () => (result ? runLeaveOneOut(result.studies, model) : []),
    [result, model],
  );
  const pooled = result ? result[model] : null;

  const downloadSvg = (svg: SVGSVGElement | null, filename: string) => {
    if (!svg) return;
    triggerBlobDownload(
      new XMLSerializer().serializeToString(svg),
      filename,
      "image/svg+xml;charset=utf-8",
    );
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
              onClick={() => setModel("random")}
              className={`rounded-lg px-3 py-1 ${model === "random" ? "bg-white text-slate-950 shadow-sm dark:bg-sky-600 dark:text-white" : "text-slate-600 dark:text-slate-300"}`}
            >
              Random (DL)
            </button>
            <button
              type="button"
              onClick={() => setModel("fixed")}
              className={`rounded-lg px-3 py-1 ${model === "fixed" ? "bg-white text-slate-950 shadow-sm dark:bg-sky-600 dark:text-white" : "text-slate-600 dark:text-slate-300"}`}
            >
              Fixed (IV)
            </button>
          </div>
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
              <div className="text-lg font-bold text-sky-600">p = {pooled.pValue}</div>
              <div className="text-[11px] text-slate-500">z = {pooled.zScore}</div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-xs text-slate-500">Heterogeneity</div>
              <div className="text-lg font-bold text-amber-600">I² = {result.iSquared}%</div>
              <div className="text-[11px] text-slate-500">Q = {result.cochransQ} (df={result.df}), τ²={result.tauSquared}</div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-xs text-slate-500">Egger&apos;s Asymmetry</div>
              <div className="text-lg font-bold text-slate-950 dark:text-white">
                {result.eggerPValue !== null ? `p = ${result.eggerPValue}` : "≥3 studies"}
              </div>
              <div className="text-[11px] text-slate-500">
                {result.eggerIntercept !== null ? `Intercept: ${result.eggerIntercept}` : "Need 3+ studies"}
              </div>
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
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
    </div>
  );
}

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
      <line x1={toX(0)} y1="16" x2={toX(0)} y2={height - 30} stroke="#94a3b8" strokeDasharray="3 3" />
      {studies.map((s, idx) => {
        const y = 28 + idx * 26;
        const wPct = model === "random" ? s.weightRandomPct : s.weightFixedPct;
        const boxSize = Math.max(5, Math.min(13, 4 + wPct * 0.16));
        return (
          <g key={s.id}>
            <text x="6" y={y + 4} fontSize="11" fill="#334155">
              {s.label.slice(0, 24)}
            </text>
            <line x1={toX(s.ciLow)} y1={y} x2={toX(s.ciHigh)} y2={y} stroke="#0f172a" strokeWidth="1.5" />
            <rect
              x={toX(s.effect) - boxSize / 2}
              y={y - boxSize / 2}
              width={boxSize}
              height={boxSize}
              fill="#0284c7"
            />
            <text x="446" y={y + 4} fontSize="10" fill="#475569">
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
            <line x1="6" y1={py - 16} x2="552" y2={py - 16} stroke="#cbd5e1" />
            <text x="6" y={py + 4} fontSize="11" fontWeight="700" fill="#0f172a">
              Pooled ({model})
            </text>
            <polygon points={pts} fill="#16a34a" />
            <text x="446" y={py + 4} fontSize="10" fontWeight="700" fill="#0f172a">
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
        fill="#f1f5f9"
        stroke="#cbd5e1"
        strokeDasharray="3 3"
      />
      <line x1={toX(pooledEffect)} y1={top} x2={toX(pooledEffect)} y2={top + height} stroke="#0284c7" strokeDasharray="4 2" />
      <line x1={left} y1={top + height} x2={left + width} y2={top + height} stroke="#64748b" />
      <line x1={left} y1={top} x2={left} y2={top + height} stroke="#64748b" />
      {studies.map((s) => (
        <circle key={s.id} cx={toX(s.effect)} cy={toY(s.standardError)} r="4.5" fill="#0f172a" opacity="0.85" />
      ))}
      <text x={left + width / 2} y="248" textAnchor="middle" fontSize="11" fill="#475569">
        Effect Size (pooled = {pooledEffect.toFixed(2)})
      </text>
      <text x="14" y={top + height / 2} textAnchor="middle" transform={`rotate(-90 14 ${top + height / 2})`} fontSize="11" fill="#475569">
        Standard Error
      </text>
    </svg>
  );
});
