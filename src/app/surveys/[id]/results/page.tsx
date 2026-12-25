import { getCurrentUser } from "@/lib/auth";
import type { Metadata } from "next";
import { buildNoindexMetadata } from "@/lib/seo";

export const metadata: Metadata = buildNoindexMetadata(
  "Survey Results - ScholarBase",
);
import { notFound } from "next/navigation";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { getSurveyResults } from "@/app/actions/surveys";
import { SurveyResultsView } from "@/components/surveys/SurveyResultsView";
import { computeSpeederSet } from "@/lib/surveys/stats";
import { redactRespondentIdentity } from "@/lib/surveys/export";

export default async function SurveyResultsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const user = await getCurrentUser();

  const survey = await getSurveyResults(id);
  if (!survey) notFound();

  // Allow access if user is author or data sharing is enabled
  const canView = survey.authorId === user?.id || survey.shareData;
  if (!canView) {
    return (
      <main className="mx-auto max-w-3xl py-6 sm:py-12">
        <Link
          prefetch={false}
          href={`/surveys/${id}`}
          className="inline-flex items-center gap-2 rounded-md px-3 py-1.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-100 hover:text-blue-700 dark:text-slate-300 dark:hover:bg-slate-800 mb-6"
        >
          <ChevronLeft className="h-5 w-4" />
          Back to Survey
        </Link>

        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-8 text-center">
          <h2 className="text-lg font-semibold text-amber-800 mb-2">
            Results Not Available
          </h2>
          <p className="text-sm text-amber-600">
            The survey creator has not enabled data sharing yet. Results will be
            available once the creator enables data sharing.
          </p>
        </div>
      </main>
    );
  }

  const isOwner = survey.authorId === user?.id;
  const forceAnonymous = survey.privacy === "ANONYMOUS";

  // Build attention-check lookup once
  const attentionChecks = survey.questions.filter(
    (q) => q.isAttentionCheck && q.attentionCheckAnswer,
  );
  const rawIndividual = (survey.responses ?? []).map((raw) => {
    const r = redactRespondentIdentity(
      { ...raw, isAnonymous: raw.isAnonymous, respondent: raw.respondent },
      forceAnonymous || !isOwner,
    );
    const durationSeconds =
      r.completedAt && r.startedAt
        ? Math.max(0, Math.round((r.completedAt.getTime() - r.startedAt.getTime()) / 1000))
        : null;
    const answerMap = new Map(r.answers.map((a) => [a.questionId, a.value]));
    let failedAttentionChecks = 0;
    for (const check of attentionChecks) {
      const val = answerMap.get(check.id);
      if (val !== undefined && String(val) !== check.attentionCheckAnswer) {
        failedAttentionChecks += 1;
      }
    }
    const meta =
      r.meta && typeof r.meta === "object" && !Array.isArray(r.meta)
        ? (r.meta as Record<string, string>)
        : null;
    return {
      id: r.id,
      createdAt: r.createdAt.toISOString(),
      startedAt: r.startedAt.toISOString(),
      completedAt: r.completedAt?.toISOString() ?? null,
      durationSeconds,
      isAnonymous: r.isAnonymous,
      assignedCondition: r.assignedCondition ?? null,
      screenedOut: r.screenedOut ?? false,
      respondentHandle: r.respondent?.handle ?? null,
      failedAttentionChecks,
      isSpeeder: false,
      meta,
      answers: Object.fromEntries(r.answers.map((a) => [a.questionId, a.value])),
    };
  });
  const { speederIds } = computeSpeederSet(rawIndividual);
  const individualResponses = rawIndividual.map((r) => ({
    ...r,
    isSpeeder: speederIds.has(r.id),
  }));

  const serializedSurvey = {
    id: survey.id,
    title: survey.title,
    totalResponses: survey.totalResponses,
    irbProtocolId: survey.irbProtocolId ?? null,
    institutionName: survey.institutionName ?? null,
    consentRequired: survey.consentRequired ?? false,
    timestampPrivacy: survey.timestampPrivacy ?? "EXACT",
    isOwner,
    individualResponses,
    questions: survey.questions.map((q) => ({
      id: q.id,
      title: q.title,
      type: q.type,
      order: q.order,
      minValue: q.minValue,
      maxValue: q.maxValue,
      archivedAt: q.archivedAt?.toISOString() ?? null,
      isAttentionCheck: q.isAttentionCheck ?? false,
      attentionCheckAnswer: q.attentionCheckAnswer ?? null,
      columnLabels: Array.isArray(q.columnLabels)
        ? q.columnLabels
            .filter((c): c is string => typeof c === "string")
            .slice(0, 10)
        : null,
      options: q.options.map((o) => ({
        id: o.id,
        value: o.value,
        label: o.label,
        order: o.order,
      })),
      answers: q.answers.map((a) => ({
        value: a.value,
      })),
    })),
  };

  return (
    <main className="mx-auto max-w-3xl py-6 sm:py-12">
      <Link
          prefetch={false}
          href={`/surveys/${id}`}
          className="inline-flex items-center gap-2 rounded-md px-3 py-1.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-100 hover:text-blue-700 dark:text-slate-300 dark:hover:bg-slate-800 mb-6"
        >
          <ChevronLeft className="h-5 w-4" />
          Back to Survey
        </Link>
      <h1 className="text-2xl font-semibold text-slate-950 mb-6">
        Survey Results
      </h1>
      <SurveyResultsView survey={serializedSurvey} surveyId={survey.id} />
    </main>
  );
}
