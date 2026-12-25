"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Download, MessageSquareText, ShieldCheck, X } from "lucide-react";
import { saveQualityAppraisalAction } from "@/app/actions/synth";
import { Select } from "@/components/ui/Select";
import {
  computeOverallRob,
  ROB_TEMPLATES,
  type RobJudgment,
} from "@/lib/synth/rob-templates";
import { exportPublicationSvg, triggerBlobDownload } from "./clientExports";
import type { WorkspaceProjectDTO } from "./workspaceTypes";

const NEXT_JUDGMENT: Record<RobJudgment, RobJudgment> = {
  UNASSESSED: "LOW",
  LOW: "SOME_CONCERNS",
  SOME_CONCERNS: "HIGH",
  HIGH: "UNASSESSED",
};

const JUDGMENT_STYLE: Record<RobJudgment, { label: string; short: string; cls: string; fill: string }> = {
  LOW: {
    label: "Low risk",
    short: "+",
    cls: "bg-emerald-500/15 text-emerald-700 border-emerald-500/30 dark:text-emerald-300",
    fill: "#22c55e",
  },
  SOME_CONCERNS: {
    label: "Some concerns",
    short: "–",
    cls: "bg-amber-500/15 text-amber-800 border-amber-500/40 dark:text-amber-200",
    fill: "#f59e0b",
  },
  HIGH: {
    label: "High risk",
    short: "×",
    cls: "bg-rose-500/15 text-rose-700 border-rose-500/35 dark:text-rose-300",
    fill: "#ef4444",
  },
  UNASSESSED: {
    label: "Unassessed",
    short: "?",
    cls: "bg-slate-100 text-slate-500 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700",
    fill: "#94a3b8",
  },
};

type StoredRobState = {
  templateId: string;
  scores: Record<string, Record<string, RobJudgment>>; // paperId -> domainKey -> judgment
  notes?: Record<string, Record<string, string>>; // paperId -> domainKey -> rationale/quote
};

export function QualityAppraisalTab({ project }: { project: WorkspaceProjectDTO }) {
  const storageKey = `scholarsynth_rob_${project.id}`;
  const [templateId, setTemplateId] = useState(ROB_TEMPLATES[0].id);
  const [scores, setScores] = useState<Record<string, Record<string, RobJudgment>>>({});
  const [notes, setNotes] = useState<Record<string, Record<string, string>>>({});
  const [editingNote, setEditingNote] = useState<{ paperId: string; paperTitle: string; domainKey: string; domainLabel: string } | null>(null);
  const chartRef = useRef<SVGSVGElement | null>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const dbState = project.qualityAppraisalJson as Partial<StoredRobState> | null | undefined;
    if (dbState && typeof dbState === "object") {
      if (dbState.templateId && ROB_TEMPLATES.some((t) => t.id === dbState.templateId)) {
        setTemplateId(dbState.templateId);
      }
      if (dbState.scores && typeof dbState.scores === "object") {
        setScores(dbState.scores);
      }
      if (dbState.notes && typeof dbState.notes === "object") {
        setNotes(dbState.notes);
      }
      return;
    }
    try {
      const saved = window.localStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<StoredRobState>;
        if (parsed.templateId && ROB_TEMPLATES.some((t) => t.id === parsed.templateId)) {
          setTemplateId(parsed.templateId);
        }
        if (parsed.scores && typeof parsed.scores === "object") {
          setScores(parsed.scores);
        }
        if (parsed.notes && typeof parsed.notes === "object") {
          setNotes(parsed.notes);
        }
      }
    } catch {
      // ignore storage errors
    }
  }, [project.qualityAppraisalJson, storageKey]);

  const persist = (
    nextTemplateId: string,
    nextScores: Record<string, Record<string, RobJudgment>>,
    nextNotes: Record<string, Record<string, string>> = notes,
  ) => {
    setTemplateId(nextTemplateId);
    setScores(nextScores);
    setNotes(nextNotes);
    try {
      window.localStorage.setItem(
        storageKey,
        JSON.stringify({ templateId: nextTemplateId, scores: nextScores, notes: nextNotes }),
      );
    } catch {
      // ignore
    }
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      void saveQualityAppraisalAction({
        projectId: project.id,
        templateId: nextTemplateId,
        scores: nextScores,
        notes: nextNotes,
      });
    }, 600);
  };

  const template = useMemo(
    () => ROB_TEMPLATES.find((t) => t.id === templateId) ?? ROB_TEMPLATES[0],
    [templateId],
  );

  const includedPapers = useMemo(
    () => project.papers.filter((p) => p.stage === "INCLUDED" && p.finalStatus === "INCLUDED"),
    [project.papers],
  );

  const domainSummary = useMemo(() => {
    return template.domains.map((d) => {
      const counts = { LOW: 0, SOME_CONCERNS: 0, HIGH: 0, UNASSESSED: 0 };
      for (const p of includedPapers) {
        const j = scores[p.id]?.[d.key] ?? "UNASSESSED";
        counts[j]++;
      }
      return { domain: d, counts };
    });
  }, [includedPapers, scores, template.domains]);

  const exportCsv = () => {
    const header = ["Study", ...template.domains.flatMap((d) => [d.label, `${d.label} Rationale`]), "Overall"];
    const rows = includedPapers.map((p) => {
      const vals = template.domains.map((d) => scores[p.id]?.[d.key] ?? "UNASSESSED");
      const paired = template.domains.flatMap((d, idx) => [
        vals[idx],
        notes[p.id]?.[d.key] ?? "",
      ]);
      const overall = computeOverallRob(vals);
      return [p.work.title, ...paired, overall]
        .map((cell) => `"${String(cell).replace(/"/g, '""')}"`)
        .join(",");
    });
    triggerBlobDownload(
      [header.map((h) => `"${h}"`).join(","), ...rows].join("\n"),
      `quality-appraisal-${template.id}.csv`,
      "text/csv;charset=utf-8",
    );
  };

  const exportChartSvg = () => {
    exportPublicationSvg(chartRef.current, `robvis-summary-${template.id}.svg`);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 rounded-3xl border border-slate-200/80 bg-white/90 p-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-900/85">
        <div className="space-y-0.5">
          <h2 className="flex items-center gap-2 text-sm font-bold text-slate-950 sm:text-base dark:text-white">
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
            Risk of Bias &amp; Quality Appraisal ({includedPapers.length} studies)
          </h2>
          <p className="text-xs text-slate-500 sm:text-sm">
            Works across Medicine, Social Science, Mixed Methods, Qualitative, Finance &amp; CS. Click any dot to cycle Low (+) → Some Concerns (–) → High (×).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={templateId}
            onChange={(e) => persist(e.target.value, scores)}
            aria-label="Appraisal rubric template"
            containerClassName="w-full sm:w-64"
            className="text-xs! sm:text-sm!"
          >
            {ROB_TEMPLATES.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </Select>
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:hover:bg-slate-800"
          >
            <Download className="h-3.5 w-3.5" />
            CSV
          </button>
          <button
            type="button"
            onClick={exportChartSvg}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-sky-600 dark:hover:bg-sky-500"
          >
            <Download className="h-3.5 w-3.5" />
            robvis SVG
          </button>
        </div>
      </div>

      {includedPapers.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white/60 p-10 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900/60">
          Include studies in <strong>2. Screening</strong> to begin domain-level Risk of Bias &amp; quality appraisal.
        </div>
      ) : (
        <>
          {/* Weighted robvis-style Summary Bar Chart */}
          <div className="rounded-3xl border border-slate-200/80 bg-white/90 p-4 dark:border-slate-800 dark:bg-slate-900/85">
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
              {template.label} — Weighted Summary Plot ({template.discipline})
            </h3>
            <div className="overflow-x-auto">
              <svg
                ref={chartRef}
                viewBox={`0 0 680 ${Math.max(120, domainSummary.length * 32 + 44)}`}
                className="w-full min-w-140 max-w-220"
                role="img"
                aria-label="Risk of bias weighted summary chart"
              >
                {domainSummary.map((row, idx) => {
                  const y = 16 + idx * 32;
                  const total = Math.max(1, includedPapers.length);
                  const barX = 240;
                  const barW = 410;
                  let offset = 0;
                  const segs = (["LOW", "SOME_CONCERNS", "HIGH", "UNASSESSED"] as RobJudgment[]).map((k) => {
                    const w = (row.counts[k] / total) * barW;
                    const x = barX + offset;
                    offset += w;
                    return { k, x, w };
                  });
                  return (
                    <g key={row.domain.key}>
                      <text
                        x="10"
                        y={y + 15}
                        fontSize="11.5"
                        data-export-fill="#334155"
                        className="fill-slate-700 dark:fill-slate-200"
                      >
                        {row.domain.label.slice(0, 34)}
                      </text>
                      {segs.map((s) =>
                        s.w > 0 ? (
                          <rect
                            key={s.k}
                            x={s.x}
                            y={y + 3}
                            width={s.w}
                            height={18}
                            fill={JUDGMENT_STYLE[s.k].fill}
                          />
                        ) : null,
                      )}
                      <rect
                        x={barX}
                        y={y + 3}
                        width={barW}
                        height={18}
                        fill="none"
                        data-export-stroke="#cbd5e1"
                        className="stroke-slate-300 dark:stroke-slate-600"
                        strokeWidth="1"
                      />
                    </g>
                  );
                })}
                <g transform={`translate(240, ${domainSummary.length * 32 + 24})`}>
                  {(["LOW", "SOME_CONCERNS", "HIGH", "UNASSESSED"] as RobJudgment[]).map((k, i) => (
                    <g key={k} transform={`translate(${i * 105}, 0)`}>
                      <rect width="10" height="10" rx="2" fill={JUDGMENT_STYLE[k].fill} />
                      <text
                        x="14"
                        y="9"
                        fontSize="10.5"
                        data-export-fill="#475569"
                        className="fill-slate-600 dark:fill-slate-300"
                      >
                        {JUDGMENT_STYLE[k].label}
                      </text>
                    </g>
                  ))}
                </g>
              </svg>
            </div>
          </div>

          {/* Traffic-Light Matrix */}
          <div className="overflow-x-auto rounded-3xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <table className="w-full min-w-180 border-separate border-spacing-0 text-left text-xs sm:text-sm">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-950">
                  <th className="sticky left-0 z-20 w-72 min-w-72 max-w-72 border-r border-b border-slate-200 bg-[#f8fafc] p-3 font-bold text-slate-800 shadow-[4px_0_8px_-4px_rgba(15,23,42,0.1)] dark:border-slate-800 dark:bg-[#020617] dark:text-slate-200 dark:shadow-[4px_0_10px_-4px_rgba(0,0,0,0.55)]">
                    Study
                  </th>
                  {template.domains.map((d) => (
                    <th key={d.key} title={d.guidance} className="relative z-0 border-b border-slate-200 bg-slate-50 p-2.5 text-center font-semibold text-slate-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
                      {d.label.split(":")[0]}
                    </th>
                  ))}
                  <th className="relative z-0 border-b border-slate-200 bg-slate-50 p-2.5 text-center font-bold text-slate-800 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200">
                    Overall
                  </th>
                </tr>
              </thead>
              <tbody>
                {includedPapers.map((p) => {
                  const rowJudgments = template.domains.map(
                    (d) => scores[p.id]?.[d.key] ?? "UNASSESSED",
                  );
                  const overall = computeOverallRob(rowJudgments);
                  return (
                    <tr key={p.id}>
                      <td className="sticky left-0 z-10 w-72 min-w-72 max-w-72 border-r border-b border-slate-200 bg-[#ffffff] p-3 font-medium text-slate-900 shadow-[4px_0_8px_-4px_rgba(15,23,42,0.08)] dark:border-slate-800 dark:bg-[#0f172a] dark:text-slate-100 dark:shadow-[4px_0_10px_-4px_rgba(0,0,0,0.55)]">
                        <span className="line-clamp-2">{p.work.title}</span>
                      </td>
                      {template.domains.map((d, idx) => {
                        const j = rowJudgments[idx];
                        const st = JUDGMENT_STYLE[j];
                        const hasNote = Boolean(notes[p.id]?.[d.key]?.trim());
                        return (
                          <td key={d.key} className="relative z-0 border-b border-slate-100 p-2 text-center dark:border-slate-800">
                            <div className="inline-flex flex-col items-center gap-1">
                              <button
                                type="button"
                                title={`${d.label}: ${st.label} (click to change)`}
                                onClick={() => {
                                  const next = NEXT_JUDGMENT[j];
                                  const nextScores = {
                                    ...scores,
                                    [p.id]: { ...(scores[p.id] ?? {}), [d.key]: next },
                                  };
                                  persist(templateId, nextScores, notes);
                                }}
                                className={`inline-flex h-8 w-8 items-center justify-center rounded-full border text-sm font-bold transition hover:scale-105 ${st.cls}`}
                              >
                                {st.short}
                              </button>
                              <button
                                type="button"
                                title={hasNote ? `Edit rationale: ${notes[p.id][d.key]}` : "Add rationale / supporting quote"}
                                onClick={() =>
                                  setEditingNote({
                                    paperId: p.id,
                                    paperTitle: p.work.title,
                                    domainKey: d.key,
                                    domainLabel: d.label,
                                  })
                                }
                                className={`inline-flex items-center gap-0.5 rounded px-1 py-0.5 text-[10px] font-medium transition ${
                                  hasNote
                                    ? "bg-sky-500/15 text-sky-700 dark:text-sky-300"
                                    : "text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                                }`}
                              >
                                <MessageSquareText className="h-2.5 w-2.5" />
                                {hasNote ? "Note" : "+"}
                              </button>
                            </div>
                          </td>
                        );
                      })}
                      <td className="relative z-0 border-b border-slate-100 p-2 text-center dark:border-slate-800">
                        <span
                          title={`Overall: ${JUDGMENT_STYLE[overall].label}`}
                          className={`inline-flex h-8 w-8 items-center justify-center rounded-full border text-sm font-bold ${JUDGMENT_STYLE[overall].cls}`}
                        >
                          {JUDGMENT_STYLE[overall].short}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Per-Domain Rationale / Supporting Quote Editor */}
          {editingNote && (
            <div className="space-y-2 rounded-3xl border border-sky-500/35 bg-sky-500/5 p-4 dark:bg-sky-950/25">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-bold uppercase tracking-wider text-sky-700 dark:text-sky-300">
                    Rationale / Quote — {editingNote.domainLabel}
                  </p>
                  <p className="truncate text-xs text-slate-600 dark:text-slate-300">
                    {editingNote.paperTitle}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingNote(null)}
                  aria-label="Close rationale editor"
                  className="rounded-lg p-1 text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <textarea
                rows={2}
                maxLength={500}
                value={notes[editingNote.paperId]?.[editingNote.domainKey] ?? ""}
                onChange={(e) => {
                  const nextNotes = {
                    ...notes,
                    [editingNote.paperId]: {
                      ...(notes[editingNote.paperId] ?? {}),
                      [editingNote.domainKey]: e.target.value,
                    },
                  };
                  persist(templateId, scores, nextNotes);
                }}
                placeholder="Write a 1-line justification or paste the verbatim quote supporting this judgment (auto-saved & included in CSV/Zenodo export)…"
                className="sb-input w-full text-xs! sm:text-sm!"
              />
            </div>
          )}
        </>
      )}
    </div>
  );
}
