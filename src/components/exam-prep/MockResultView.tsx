"use client";

import Link from "next/link";
import { useState } from "react";
import {
  Award,
  BarChart3,
  BookmarkCheck,
  CheckCircle2,
  Clock,
  RotateCcw,
  Target,
  Timer,
  TrendingDown,
  TrendingUp,
  Trophy,
  XCircle,
  Zap,
} from "lucide-react";
import { RichContent } from "@/components/content/RichContent";
import { InfoTooltip } from "@/components/ui/InfoTooltip";
import {
  CUTOFF_CATEGORY_LABELS,
  evaluateCutoffStatus,
  getCutoffReference,
  type CutoffCategory,
} from "@/lib/exam-prep/cutoffs";
import { withReturnTo } from "@/lib/exam-prep/navigation";
import { normalizeQuestionOptions } from "@/lib/exam-prep/validation";

interface ResultProps {
  attempt: {
    id: string;
    paperId?: string | null;
    subjectId?: string | null;
    unitId?: string | null;
    score: number;
    maxScore: number;
    accuracy: number;
    attemptedCount: number;
    correctCount: number;
    incorrectCount: number;
    totalQuestions: number;
    timeTakenSeconds: number;
    paper?: { title: string; slug: string } | null;
    subject?: { name: string; slug: string } | null;
    unit?: { unitNumber: number; title: string } | null;
    responses: Array<{
      id: string;
      selectedOptionIds: string[];
      isCorrect: boolean | null;
      isMarkedForReview?: boolean;
      timeSpentSeconds?: number;
      question: {
        id: string;
        slug: string;
        questionNumber: number | null;
        stem: string;
        options: unknown;
        correctOptionIds: string[];
        questionType?: string;
        correctAnswerText?: string | null;
        acceptedAnswers?: unknown;
        answerStatus: string;
        explanation?: string | null;
        marks: number;
        unit?: { id?: string; unitNumber: number; title: string } | null;
      };
    }>;
  };
  rankSummary: {
    rank: number;
    totalParticipants: number;
    percentile: number;
  } | null;
  leaderboard: Array<{
    attemptId: string;
    userId: string;
    name: string | null;
    handle: string | null;
    score: number;
    maxScore: number;
    accuracy: number;
    timeTakenSeconds: number;
    rank: number;
  }>;
  previousAttempt?: {
    id: string;
    score: number;
    maxScore: number;
    accuracy: number;
    timeTakenSeconds: number;
  } | null;
}

export function MockResultView({
  attempt,
  rankSummary,
  leaderboard,
  previousAttempt,
}: ResultProps) {
  const [filter, setFilter] = useState<
    "all" | "incorrect" | "correct" | "unattempted" | "marked"
  >("all");
  const [cutoffCategory, setCutoffCategory] = useState<CutoffCategory>("UR");

  const filteredResponses = attempt.responses.filter((r) => {
    if (filter === "correct") return r.isCorrect === true;
    if (filter === "incorrect") return r.isCorrect === false;
    if (filter === "unattempted") return r.isCorrect === null;
    if (filter === "marked") return Boolean(r.isMarkedForReview);
    return true;
  });

  const filterCounts = {
    all: attempt.responses.length,
    incorrect: attempt.responses.filter((r) => r.isCorrect === false).length,
    correct: attempt.responses.filter((r) => r.isCorrect === true).length,
    unattempted: attempt.responses.filter((r) => r.isCorrect === null).length,
    marked: attempt.responses.filter((r) => Boolean(r.isMarkedForReview)).length,
  };

  const retakeHref = attempt.paperId
    ? `/learn/mock/${attempt.paperId}?fresh=1`
    : (() => {
        const qs = new URLSearchParams();
        if (attempt.subjectId) qs.set("subjectId", attempt.subjectId);
        if (attempt.unitId) qs.set("unitId", attempt.unitId);
        qs.set("count", String(Math.max(5, attempt.totalQuestions || 25)));
        qs.set("fresh", "1");
        return `/learn/mock/practice?${qs.toString()}`;
      })();

  const returnToScorecard = `/learn/mock/attempt/${attempt.id}`;
  const mins = Math.floor(attempt.timeTakenSeconds / 60);
  const secs = attempt.timeTakenSeconds % 60;

  const scorePercent =
    attempt.maxScore > 0
      ? Math.round((attempt.score / attempt.maxScore) * 1000) / 10
      : 0;
  const cutoffRef = getCutoffReference(attempt.subject?.slug);
  const cutoffBand = cutoffRef.bands[cutoffCategory];
  const cutoffEval = evaluateCutoffStatus(scorePercent, cutoffBand);

  const unitStatsMap = new Map<
    string,
    {
      unitId?: string;
      unitNumber: number;
      title: string;
      total: number;
      correct: number;
      attempted: number;
    }
  >();
  let timeSinks = 0;
  let sillyMistakes = 0;
  let mastered = 0;
  let hasTimingData = false;

  for (const resp of attempt.responses) {
    const t = resp.timeSpentSeconds ?? 0;
    if (t > 0) hasTimingData = true;
    if (resp.isCorrect === false && t > 90) timeSinks += 1;
    if (resp.isCorrect === false && t > 0 && t < 15) sillyMistakes += 1;
    if (resp.isCorrect === true && t > 0 && t < 45) mastered += 1;

    if (resp.question.unit) {
      const key = String(resp.question.unit.unitNumber);
      const existing = unitStatsMap.get(key);
      if (existing) {
        existing.total += 1;
        if (resp.isCorrect !== null) existing.attempted += 1;
        if (resp.isCorrect === true) existing.correct += 1;
      } else {
        unitStatsMap.set(key, {
          unitId: resp.question.unit.id,
          unitNumber: resp.question.unit.unitNumber,
          title: resp.question.unit.title,
          total: 1,
          attempted: resp.isCorrect !== null ? 1 : 0,
          correct: resp.isCorrect === true ? 1 : 0,
        });
      }
    }
  }

  const unitStats = Array.from(unitStatsMap.values())
    .map((u) => ({
      ...u,
      accuracy: u.total > 0 ? Math.round((u.correct / u.total) * 100) : 0,
    }))
    .toSorted((a, b) => a.unitNumber - b.unitNumber);
  const weakestUnit =
    unitStats.length > 0
      ? unitStats.reduce((min, cur) => (cur.accuracy < min.accuracy ? cur : min))
      : null;

  const scoreDelta = previousAttempt ? attempt.score - previousAttempt.score : null;
  const accuracyDelta = previousAttempt
    ? Math.round((attempt.accuracy - previousAttempt.accuracy) * 10) / 10
    : null;
  const timeDelta = previousAttempt
    ? attempt.timeTakenSeconds - previousAttempt.timeTakenSeconds
    : null;

  return (
    <div className="mx-auto max-w-4xl space-y-6 py-6 sm:py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            CBT Mock Scorecard
          </p>
          <h1 className="text-2xl font-bold text-slate-950 dark:text-white sm:text-3xl">
            {attempt.paper?.title ??
              (attempt.unit
                ? `Unit ${attempt.unit.unitNumber}: ${attempt.unit.title}`
                : attempt.subject?.name ?? "Practice Test")}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={retakeHref}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-950 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-950 dark:hover:bg-slate-200"
            prefetch={false}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Try Again
          </Link>
          <Link
            href="/learn?tab=mocks"
            className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            prefetch={false}
          >
            Back to CBT Mocks
          </Link>
        </div>
      </div>

      {/* Metrics grid */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <Award className="h-4 w-4 text-emerald-600" /> Score
          </div>
          <p className="mt-1 text-2xl font-bold text-slate-950 dark:text-white">
            {attempt.score} <span className="text-sm font-normal text-slate-500">/ {attempt.maxScore}</span>
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <Target className="h-4 w-4 text-sky-600" /> Accuracy
          </div>
          <p className="mt-1 text-2xl font-bold text-slate-950 dark:text-white">
            {attempt.accuracy}%
          </p>
          <p className="text-[11px] text-slate-500">
            {attempt.correctCount} right · {attempt.incorrectCount} wrong
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <Clock className="h-4 w-4 text-amber-600" /> Time Taken
          </div>
          <p className="mt-1 text-2xl font-bold text-slate-950 dark:text-white">
            {mins}m {secs}s
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <Trophy className="h-4 w-4 text-violet-600 dark:text-violet-400" />
            <span>Rank</span>
            {!rankSummary ? (
              <InfoTooltip message="This attempt isn't ranked on a public leaderboard because it was generated as a Custom Drill (a tailored practice set) rather than a standardized fixed paper." />
            ) : null}
          </div>
          {rankSummary ? (
            <>
              <p className="mt-1 text-2xl font-bold text-slate-950 dark:text-white">
                #{rankSummary.rank}{" "}
                <span className="text-sm font-normal text-slate-500">
                  / {rankSummary.totalParticipants}
                </span>
              </p>
              <p className="text-[11px] text-slate-500">
                {rankSummary.totalParticipants >= 10
                  ? `${rankSummary.percentile} percentile`
                  : "Percentile unlocks at 10+ ranked scholars"}
              </p>
            </>
          ) : (
            <p className="mt-1 text-sm font-semibold text-slate-600 dark:text-slate-300">
              Custom Drill
            </p>
          )}
        </div>
      </div>

      {/* Attempt Delta */}
      {previousAttempt && scoreDelta !== null && accuracyDelta !== null && timeDelta !== null ? (
        <section className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50/90 px-4 py-3 text-xs dark:border-slate-800 dark:bg-slate-900/70">
          <span className="font-semibold text-slate-800 dark:text-slate-100">
            Compared to your previous attempt:
          </span>
          <span
            className={`inline-flex items-center gap-1 font-semibold ${
              scoreDelta >= 0
                ? "text-emerald-700 dark:text-emerald-300"
                : "text-rose-700 dark:text-rose-300"
            }`}
          >
            {scoreDelta >= 0 ? <TrendingUp className="h-3.5 w-3.5" /> : <TrendingDown className="h-3.5 w-3.5" />}
            {scoreDelta >= 0 ? "+" : ""}
            {scoreDelta} score
          </span>
          <span
            className={`font-semibold ${
              accuracyDelta >= 0
                ? "text-emerald-700 dark:text-emerald-300"
                : "text-rose-700 dark:text-rose-300"
            }`}
          >
            {accuracyDelta >= 0 ? "+" : ""}
            {accuracyDelta}% accuracy
          </span>
          <span className="text-slate-600 dark:text-slate-300">
            {timeDelta <= 0 ? "" : "+"}
            {timeDelta}s time
          </span>
        </section>
      ) : null}

      {/* Official NTA Cutoff Benchmark Gauge */}
      <section className="space-y-3 rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-950 dark:text-white">
              NTA Cutoff Reference Gauge
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {cutoffRef.label} · {cutoffRef.cycleLabel} (indicative only)
            </p>
          </div>
          <div className="flex flex-wrap gap-1">
            {(Object.keys(CUTOFF_CATEGORY_LABELS) as CutoffCategory[]).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCutoffCategory(cat)}
                className={`rounded-lg px-2 py-1 text-[11px] font-semibold transition-colors ${
                  cutoffCategory === cat
                    ? "bg-slate-950 text-white dark:bg-slate-100 dark:text-slate-950"
                    : "border border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                }`}
              >
                {cat === "UR" ? "UR" : cat.replace("_", "-")}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="relative h-3 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            <div
              className={`h-full rounded-full transition-all ${
                cutoffEval.status === "jrf"
                  ? "bg-emerald-500"
                  : cutoffEval.status === "assistant_professor"
                    ? "bg-sky-500"
                    : cutoffEval.status === "phd"
                      ? "bg-amber-500"
                      : "bg-rose-500"
              }`}
              style={{ width: `${Math.min(100, Math.max(0, scorePercent))}%` }}
            />
            <span
              title={`PhD ${cutoffBand.phdPercent}%`}
              className="absolute top-0 h-full w-0.5 bg-amber-600"
              style={{ left: `${cutoffBand.phdPercent}%` }}
            />
            <span
              title={`Asst Prof ${cutoffBand.assistantProfessorPercent}%`}
              className="absolute top-0 h-full w-0.5 bg-sky-600"
              style={{ left: `${cutoffBand.assistantProfessorPercent}%` }}
            />
            <span
              title={`JRF ${cutoffBand.jrfPercent}%`}
              className="absolute top-0 h-full w-0.5 bg-emerald-700"
              style={{ left: `${cutoffBand.jrfPercent}%` }}
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-slate-800 dark:text-slate-100">
              Your score: {scorePercent}% — {cutoffEval.label}
              {cutoffEval.gapToJrf > 0 ? ` (${cutoffEval.gapToJrf}% to JRF band)` : ""}
            </span>
            <span className="text-slate-500 dark:text-slate-400">
              PhD {cutoffBand.phdPercent}% · Asst Prof {cutoffBand.assistantProfessorPercent}% · JRF {cutoffBand.jrfPercent}%
            </span>
          </div>
        </div>
      </section>

      {/* Time Diagnostics */}
      {hasTimingData ? (
        <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="flex items-start gap-2.5 rounded-2xl border border-rose-200/80 bg-rose-50/60 p-3.5 dark:border-rose-900/60 dark:bg-rose-950/25">
            <Timer className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
            <div>
              <p className="text-xs font-semibold text-rose-900 dark:text-rose-200">
                Time Sinks ({timeSinks})
              </p>
              <p className="text-[11px] text-rose-700/90 dark:text-rose-300/80">
                Wrong &amp; spent over 90s
              </p>
            </div>
          </div>
          <div className="flex items-start gap-2.5 rounded-2xl border border-amber-200/80 bg-amber-50/60 p-3.5 dark:border-amber-900/60 dark:bg-amber-950/25">
            <Zap className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <div>
              <p className="text-xs font-semibold text-amber-900 dark:text-amber-200">
                Silly Mistakes ({sillyMistakes})
              </p>
              <p className="text-[11px] text-amber-700/90 dark:text-amber-300/80">
                Wrong &amp; answered under 15s
              </p>
            </div>
          </div>
          <div className="flex items-start gap-2.5 rounded-2xl border border-emerald-200/80 bg-emerald-50/60 p-3.5 dark:border-emerald-900/60 dark:bg-emerald-950/25">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <div>
              <p className="text-xs font-semibold text-emerald-900 dark:text-emerald-200">
                Mastered ({mastered})
              </p>
              <p className="text-[11px] text-emerald-700/90 dark:text-emerald-300/80">
                Right &amp; solved under 45s
              </p>
            </div>
          </div>
        </section>
      ) : null}

      {/* Unit-wise Mastery Breakdown */}
      {unitStats.length > 0 ? (
        <section className="space-y-3 rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-950 dark:text-white">
              <BarChart3 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              Unit-Wise Mastery
            </h2>
            {weakestUnit && weakestUnit.accuracy < 60 && attempt.subjectId ? (
              <Link
                href={`/learn/mock/practice?subjectId=${attempt.subjectId}${weakestUnit.unitId ? `&unitId=${weakestUnit.unitId}` : ""}&count=15&fresh=1`}
                className="rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                prefetch={false}
              >
                Practice Weakest Unit →
              </Link>
            ) : null}
          </div>
          <div className="space-y-2.5">
            {unitStats.map((u) => (
              <div key={u.unitNumber} className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="truncate font-medium text-slate-800 dark:text-slate-100">
                    Unit {u.unitNumber}: {u.title}
                  </span>
                  <span className="shrink-0 font-semibold text-slate-600 dark:text-slate-300">
                    {u.correct}/{u.total} ({u.accuracy}%)
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div
                    className={`h-full rounded-full ${
                      u.accuracy >= 70
                        ? "bg-emerald-500"
                        : u.accuracy >= 45
                          ? "bg-amber-500"
                          : "bg-rose-500"
                    }`}
                    style={{ width: `${u.accuracy}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {/* Leaderboard */}
      {leaderboard.length > 0 ? (
        <section className="rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="mb-3 flex items-center gap-2 text-base font-bold text-slate-950 dark:text-white">
            <Trophy className="h-4 w-4 text-amber-500" />
            Paper Leaderboard (Top 10)
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
                  <th className="py-2 pr-3">Rank</th>
                  <th className="py-2 pr-3">Scholar</th>
                  <th className="py-2 pr-3">Score</th>
                  <th className="py-2 pr-3">Accuracy</th>
                  <th className="py-2">Time</th>
                </tr>
              </thead>
              <tbody>
                {leaderboard.map((row) => (
                  <tr
                    key={row.attemptId}
                    className={`border-b border-slate-100 last:border-0 dark:border-slate-800/60 ${
                      row.attemptId === attempt.id ? "bg-emerald-50/70 font-semibold dark:bg-emerald-950/30" : ""
                    }`}
                  >
                    <td className="py-2.5 pr-3">#{row.rank}</td>
                    <td className="py-2.5 pr-3">
                      <Link href={`/scholars/${row.userId}`} className="hover:underline" prefetch={false}>
                        {row.name || row.handle || "Scholar"}
                      </Link>
                    </td>
                    <td className="py-2.5 pr-3">
                      {row.score}/{row.maxScore}
                    </td>
                    <td className="py-2.5 pr-3">{row.accuracy}%</td>
                    <td className="py-2.5">
                      {Math.floor(row.timeTakenSeconds / 60)}m {row.timeTakenSeconds % 60}s
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {/* Solution breakdown */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-slate-950 dark:text-white">
            Question-by-Question Review
          </h2>
          <div className="flex flex-wrap gap-1.5">
            {(["all", "incorrect", "correct", "unattempted", "marked"] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold capitalize transition-colors ${
                  filter === tab
                    ? "bg-slate-950 text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-950 dark:hover:bg-slate-200"
                    : "border border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                }`}
              >
                {tab} ({filterCounts[tab]})
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-4">
          {filteredResponses.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:text-slate-400">
              {filter === "incorrect"
                ? "No incorrect answers in this attempt — excellent work!"
                : filter === "correct"
                  ? "No correct answers in this attempt yet. Review the explanations and retry."
                  : filter === "unattempted"
                    ? "All questions were attempted. Nothing left unanswered!"
                    : filter === "marked"
                      ? "No questions were marked for review in this attempt."
                      : "No responses recorded for this attempt."}
            </div>
          ) : null}
          {filteredResponses.map((resp, idx) => {
            const q = resp.question;
            const opts = normalizeQuestionOptions(q.options);
            return (
              <article
                key={resp.id}
                className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold">Q{q.questionNumber ?? idx + 1}</span>
                    {resp.isCorrect === true ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 font-semibold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Correct
                      </span>
                    ) : resp.isCorrect === false ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 font-semibold text-rose-800 dark:bg-rose-950/60 dark:text-rose-300">
                        <XCircle className="h-3.5 w-3.5" /> Incorrect
                      </span>
                    ) : (
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                        Unattempted
                      </span>
                    )}
                    {resp.isMarkedForReview ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-violet-100 px-2 py-0.5 font-semibold text-violet-800 dark:bg-violet-950/60 dark:text-violet-300">
                        <BookmarkCheck className="h-3 w-3" /> Marked for Review
                      </span>
                    ) : null}
                    {(resp.timeSpentSeconds ?? 0) > 0 ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        <Clock className="h-3 w-3" /> {resp.timeSpentSeconds}s
                      </span>
                    ) : null}
                    {q.unit ? (
                      <span className="text-slate-500 dark:text-slate-400">
                        Unit {q.unit.unitNumber}: {q.unit.title}
                      </span>
                    ) : null}
                  </div>
                  <Link
                    href={withReturnTo(`/learn/questions/${q.slug}`, returnToScorecard)}
                    className="font-semibold text-slate-700 underline-offset-4 hover:underline dark:text-slate-200"
                    prefetch={false}
                  >
                    Open discussion →
                  </Link>
                </div>

                <RichContent
                  content={q.stem}
                  compact={true}
                  preserveLineBreaks
                  normalizeExamContent
                  className="text-sm"
                />

                {q.questionType === "NUMERIC_ENTRY" ? (
                  <div className="grid gap-2 rounded-lg border border-slate-200 p-3 text-sm dark:border-slate-700 sm:grid-cols-2">
                    <p><strong>Your answer:</strong> {resp.selectedOptionIds[0] || "Unanswered"}</p>
                    <p><strong>Official answer:</strong> {q.correctAnswerText || "Pending"}</p>
                  </div>
                ) : <div className="grid gap-1.5 text-xs sm:grid-cols-2">
                  {opts.map((opt) => {
                    const picked = resp.selectedOptionIds.includes(opt.id);
                    const right = q.correctOptionIds.includes(opt.id);
                    return (
                      <div
                        key={opt.id}
                        className={`rounded-lg border px-2.5 py-1.5 ${
                          right
                            ? "border-emerald-500 bg-emerald-50 text-emerald-950 dark:bg-emerald-950/40 dark:text-emerald-100"
                            : picked
                              ? "border-rose-400 bg-rose-50 text-rose-950 dark:bg-rose-950/40 dark:text-rose-100"
                              : "border-slate-200 dark:border-slate-700"
                        }`}
                      >
                        <div>
                          <strong>({opt.label})</strong> {opt.text}
                          {opt.imageUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element -- remote option content; project images are unoptimized.
                            <img
                              src={opt.imageUrl}
                              alt={`Option ${opt.label}`}
                              loading="lazy"
                              className="mt-1 max-h-36 w-auto rounded border border-slate-200 bg-white object-contain dark:border-slate-700"
                            />
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                </div>}

                {q.explanation ? (
                  <div className="rounded-xl bg-slate-50 p-3 text-xs dark:bg-slate-800/60">
                    <RichContent
                      content={q.explanation}
                      compact={true}
                      preserveLineBreaks
                      normalizeExamContent
                    />
                  </div>
                ) : null}
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
