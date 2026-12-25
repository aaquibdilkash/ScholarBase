"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  Bookmark,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import type { MyStudyData, MyStudyQuestionItem } from "@/app/actions/exam-prep";
import {
  getDueSrsQuestionIds,
  practiceStorageKey,
  readPracticeMap,
  readSrsMap,
  recordSrsReview,
  srsStorageKey,
  type SrsEntry,
} from "@/lib/exam-prep/local-progress";
import { withReturnTo } from "@/lib/exam-prep/navigation";
import { formatPaperSessionLabel } from "@/lib/format";
import { stripHtmlTags } from "@/lib/html";

function previewStem(stem: string): string {
  const plain = stripHtmlTags(stem).replace(/\s+/g, " ").trim();
  return plain.length > 160 ? `${plain.slice(0, 157)}...` : plain;
}

export function MyStudyView({
  data,
  currentUserId,
}: {
  data: MyStudyData;
  currentUserId?: string | null;
}) {
  const [srsMap, setSrsMap] = useState<Record<string, SrsEntry>>({});
  const [reviseIds, setReviseIds] = useState<string[]>([]);

  const pKey = practiceStorageKey(currentUserId);
  const sKey = srsStorageKey(currentUserId);

  useEffect(() => {
    const pMap = readPracticeMap(pKey);
    const flagged = Object.entries(pMap)
      .filter(([, status]) => status === "revise")
      .map(([id]) => id);
    setReviseIds(flagged);
    setSrsMap(readSrsMap(sKey));
  }, [pKey, sKey]);

  const itemById = useMemo(() => {
    const map = new Map<string, MyStudyQuestionItem>();
    for (const m of data.mistakes) map.set(m.id, m);
    for (const b of data.bookmarks) {
      if (!map.has(b.id)) map.set(b.id, b);
    }
    return map;
  }, [data.mistakes, data.bookmarks]);

  const dueIds = useMemo(() => {
    const candidates = [...reviseIds, ...data.mistakes.map((m) => m.id)];
    return getDueSrsQuestionIds(candidates, srsMap, undefined, 15);
  }, [reviseIds, data.mistakes, srsMap]);

  const mistakesByUnit = useMemo(() => {
    const groups = new Map<
      string,
      {
        key: string;
        subjectId: string;
        subjectName: string;
        unitId?: string;
        unitLabel: string;
        items: MyStudyQuestionItem[];
      }
    >();
    for (const item of data.mistakes) {
      const key = item.unit
        ? `${item.subject.id}:${item.unit.id}`
        : `${item.subject.id}:general`;
      const existing = groups.get(key);
      if (existing) {
        existing.items.push(item);
      } else {
        groups.set(key, {
          key,
          subjectId: item.subject.id,
          subjectName: item.subject.name,
          unitId: item.unit?.id,
          unitLabel: item.unit
            ? `Unit ${item.unit.unitNumber}: ${item.unit.title}`
            : "Mixed / Uncategorized",
          items: [item],
        });
      }
    }
    return Array.from(groups.values()).toSorted(
      (a, b) => b.items.length - a.items.length,
    );
  }, [data.mistakes]);

  if (!data.signedIn) {
    return (
      <section className="rounded-3xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-lg font-bold text-slate-950 dark:text-white">
          Sign in to open your Study Workspace
        </h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-slate-600 dark:text-slate-300">
          Your Mistake Notebook, saved bookmarks, and daily spaced-repetition review queue live here automatically once you sign in.
        </p>
        <Link
          href="/login?next=/learn?tab=study"
          className="mt-5 inline-flex items-center rounded-xl bg-slate-950 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-950 dark:hover:bg-slate-200"
          prefetch={false}
        >
          Sign in to ScholarBase
        </Link>
      </section>
    );
  }

  const handleReview = (questionId: string, grade: "again" | "good") => {
    const next = recordSrsReview(sKey, questionId, grade);
    setSrsMap((prev) => ({ ...prev, [questionId]: next }));
  };

  return (
    <div className="space-y-6">
      {/* Daily Spaced Repetition Queue */}
      <section className="space-y-3 rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-950 dark:text-white">
              <Sparkles className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              Due for Review ({dueIds.length})
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Spaced-repetition intervals (1d → 3d → 7d → 21d) stored privately in your browser.
            </p>
          </div>
        </div>

        {dueIds.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-slate-200 p-5 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
            You&apos;re all caught up! Attempt a CBT Mock or flag any question as &ldquo;Revise Again&rdquo; to populate your daily queue.
          </p>
        ) : (
          <div className="space-y-2.5">
            {dueIds.map((id) => {
              const item = itemById.get(id);
              if (!item) return null;
              return (
                <article
                  key={id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/40"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      <span>{item.subject.name}</span>
                      {item.unit ? (
                        <>
                          <span>·</span>
                          <span>Unit {item.unit.unitNumber}</span>
                        </>
                      ) : null}
                    </div>
                    <Link
                      href={withReturnTo(`/learn/questions/${item.slug}`, "/learn?tab=study")}
                      className="mt-0.5 block text-sm font-medium text-slate-900 hover:underline dark:text-slate-100"
                      prefetch={false}
                    >
                      {previewStem(item.stem)}
                    </Link>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleReview(id, "again")}
                      className="inline-flex items-center gap-1 rounded-xl border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-300"
                    >
                      <RotateCcw className="h-3 w-3" /> Again (1d)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleReview(id, "good")}
                      className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      <CheckCircle2 className="h-3 w-3" /> Got it
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Recent Mock Attempts */}
      <section className="space-y-3 rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-950 dark:text-white">
              <ClipboardCheck className="h-4 w-4 text-violet-600 dark:text-violet-400" />
              Recent Mock Attempts ({data.recentAttempts.length})
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Jump back into any submitted scorecard to review explanations and diagnostics.
            </p>
          </div>
          <Link
            href="/learn?tab=mocks"
            className="text-xs font-semibold text-slate-700 underline-offset-4 hover:underline dark:text-slate-200"
            prefetch={false}
          >
            Start new mock →
          </Link>
        </div>

        {data.recentAttempts.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-slate-200 p-5 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
            No submitted CBT mocks yet. Launch a paper or custom drill to start tracking scorecards here.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
            {data.recentAttempts.map((attempt) => {
              const mins = Math.floor(attempt.timeTakenSeconds / 60);
              const secs = attempt.timeTakenSeconds % 60;
              return (
                <Link
                  key={attempt.id}
                  href={`/learn/mock/attempt/${attempt.id}`}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50"
                  prefetch={false}
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {attempt.title}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {attempt.accuracy}% accuracy · {mins}m {secs}s
                      {attempt.submittedAt
                        ? ` · ${new Date(attempt.submittedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`
                        : ""}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <span className="font-bold tabular-nums text-slate-950 dark:text-white">
                      {attempt.score}/{attempt.maxScore}
                    </span>
                    <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                      Scorecard →
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      {/* Mistake Notebook */}
      <section className="space-y-3 rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-950 dark:text-white">
              <Clock className="h-4 w-4 text-rose-600 dark:text-rose-400" />
              Mistake Notebook ({data.mistakes.length})
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Questions answered incorrectly in submitted CBT mocks and timed drills.
            </p>
          </div>
        </div>

        {mistakesByUnit.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-slate-200 p-5 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
            No mistakes recorded yet. Start a timed CBT mock to automatically track weak areas.
          </p>
        ) : (
          <div className="space-y-4">
            {mistakesByUnit.map((group) => (
              <div key={group.key} className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2 dark:border-slate-800">
                  <div>
                    <p className="text-xs font-semibold text-slate-900 dark:text-white">
                      {group.subjectName} — {group.unitLabel}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {group.items.length} {group.items.length === 1 ? "mistake" : "mistakes"}
                    </p>
                  </div>
                  <Link
                    href={`/learn/mock/practice?subjectId=${group.subjectId}${group.unitId ? `&unitId=${group.unitId}` : ""}&count=15&fresh=1`}
                    className="rounded-xl bg-slate-950 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-950 dark:hover:bg-slate-200"
                    prefetch={false}
                  >
                    Drill This Unit →
                  </Link>
                </div>
                <ul className="space-y-1.5">
                  {group.items.slice(0, 6).map((item) => (
                    <li key={item.id}>
                      <Link
                        href={withReturnTo(`/learn/questions/${item.slug}`, "/learn?tab=study")}
                        className="block rounded-xl px-2.5 py-2 text-xs text-slate-700 hover:bg-slate-50 sm:text-sm dark:text-slate-200 dark:hover:bg-slate-800/60"
                        prefetch={false}
                      >
                        {previewStem(item.stem)}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Saved Bookmarks */}
      <section className="space-y-3 rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="flex items-center gap-2 text-base font-bold text-slate-950 dark:text-white">
          <Bookmark className="h-4 w-4 text-sky-600 dark:text-sky-400" />
          Saved Bookmarks ({data.bookmarks.length})
        </h2>

        {data.bookmarks.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-slate-200 p-5 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
            Bookmark tricky PYQs from the Question Bank to keep them handy here.
          </p>
        ) : (
          <div className="space-y-2">
            {data.bookmarks.map((item) => (
              <Link
                key={item.id}
                href={withReturnTo(`/learn/questions/${item.slug}`, "/learn?tab=study")}
                className="block rounded-2xl border border-slate-200 p-3.5 hover:border-slate-300 dark:border-slate-800 dark:hover:border-slate-700"
                prefetch={false}
              >
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  <span>{item.subject.name}</span>
                  {item.unit ? <span>· Unit {item.unit.unitNumber}</span> : null}
                  {item.paper ? <span>· {formatPaperSessionLabel(item.paper)}</span> : null}
                </div>
                <p className="mt-1 text-sm font-medium text-slate-900 dark:text-slate-100">
                  {previewStem(item.stem)}
                </p>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
