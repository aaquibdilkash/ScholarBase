import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { getSurvey, getSurveyResponse } from "@/app/actions/surveys";
import { buildMetadata, buildNoindexMetadata } from "@/lib/seo";
import { parseSkipLogic, parseColumnLabels } from "@/lib/surveys/logic";
import { RichContent } from "@/components/content/RichContent";
import { SurveyResponseForm } from "@/components/surveys/SurveyResponseForm";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const user = await getCurrentUser();
  const survey = await getSurvey(id, user?.id).catch(() => null);
  if (!survey) return buildNoindexMetadata("Survey not found");
  if (survey.visibility === "UNLISTED") {
    return buildNoindexMetadata(survey.title);
  }
  return buildMetadata({
    title: survey.title,
    description: survey.description || `Research survey: ${survey.title}.`,
    path: `/s/${survey.id}`,
    type: "article",
    section: "Research Survey",
  });
}

/**
 * Distraction-free respondent route (`/s/[id]`).
 * Strips community sidebars, upvotes, comments, and footer so external
 * participants (Prolific, SONA, institutional emails, embeds) stay focused.
 */
export default async function FocusSurveyPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const user = await getCurrentUser();
  const survey = await getSurvey(id, user?.id);
  if (!survey) notFound();

  const response = user ? await getSurveyResponse(id, user.id) : null;
  const hasResponded = Boolean(response);
  const isGuest = !user;

  const isExpired = Boolean(survey.closesAt && new Date(survey.closesAt) <= new Date());
  const isQuotaReached = Boolean(
    survey.responseQuota &&
      survey.totalResponses >= survey.responseQuota &&
      !hasResponded,
  );
  const isOpen = survey.status === "OPEN" && !isExpired && !isQuotaReached;

  const responseQuestions = survey.questions.map((q) => ({
    ...q,
    skipLogic: parseSkipLogic(q.skipLogic),
    columnLabels: parseColumnLabels(q.columnLabels),
  }));

  return (
    <main className="mx-auto min-h-screen w-full max-w-3xl px-4 py-6 sm:px-6 sm:py-10">
      <article className="sb-card min-w-0 w-full overflow-x-clip p-4 sm:p-8">
        {(survey.institutionName || survey.irbProtocolId) && (
          <div className="mb-4 flex flex-wrap items-center gap-2 rounded-xl border border-indigo-100 bg-indigo-50/70 px-3 py-2 text-xs font-semibold text-indigo-800 dark:border-indigo-900/50 dark:bg-indigo-950/30 dark:text-indigo-200">
            <ShieldCheck className="h-4 w-4 shrink-0" />
            {survey.institutionName && <span>{survey.institutionName}</span>}
            {survey.institutionName && survey.irbProtocolId && <span>·</span>}
            {survey.irbProtocolId && <span>IRB: {survey.irbProtocolId}</span>}
          </div>
        )}

        <h1 className="min-w-0 wrap-break-word text-xl font-bold text-slate-950 dark:text-white sm:text-2xl">
          {survey.title}
        </h1>

        {survey.description && (
          <RichContent
            content={survey.description}
            className="mt-2 text-sm leading-relaxed text-slate-700 dark:text-slate-300"
          />
        )}

        <div className="mt-6 border-t border-slate-200 pt-6 dark:border-slate-700">
          {isOpen ? (
            <SurveyResponseForm
              key={response?.id ?? "focus-no-response"}
              surveyId={survey.id}
              questions={responseQuestions}
              blocks={survey.blocks ?? []}
              privacy={survey.privacy}
              hasResponded={hasResponded}
              response={response}
              consentRequired={survey.consentRequired === true}
              consentText={survey.consentText}
              isGuest={isGuest}
              loginRequired={survey.loginRequired}
              accessCodeRequired={Boolean(survey.accessCode)}
            />
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-8 text-center dark:border-slate-700 dark:bg-slate-800/50">
              <p className="font-medium text-slate-600 dark:text-slate-300">
                {isQuotaReached
                  ? "This survey has reached its target response quota."
                  : isExpired
                    ? "This survey has passed its closing date."
                    : "This survey is closed for responses."}
              </p>
            </div>
          )}
        </div>
      </article>

      <footer className="mt-6 text-center text-xs text-slate-500 dark:text-slate-400">
        Powered by{" "}
        <Link
          href={`/surveys/${survey.id}`}
          prefetch={false}
          className="font-semibold text-blue-600 hover:underline dark:text-blue-400"
        >
          ScholarBase
        </Link>
        {" · Free open-source academic research surveys"}
      </footer>
    </main>
  );
}
