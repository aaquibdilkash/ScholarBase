"use client";
import { Select } from "@/components/ui/Select";

import { useRouter } from "next/navigation";
import { createJournal, updateJournal } from "@/app/actions/journals";
import { SubmitBtnWithAuth } from "@/components/ui/SubmitBtnWithAuth";
import { useFormDraft } from "@/hooks/useFormDraft";
import { useFormSubmit } from "@/hooks/useFormSubmit";
import { Editor } from "@/components/ui/Editor";
import { FormCancelButton } from "@/components/ui/FormCancelButton";
import { useQueryClient } from "@tanstack/react-query";
import { upsertToList } from "@/utils/cacheMutation";
import { CautionNote } from "@/components/ui/CautionNote";
import {
  MAX_JOURNAL_TITLE,
  MAX_JOURNAL_ISSN,
  MAX_JOURNAL_DESCRIPTION,
  MAX_JOURNAL_PUBLISHER,
  MAX_JOURNAL_WEBSITE,
  MAX_JOURNAL_SUBJECT_AREA,
} from "@/lib/constants";
import { getRichTextLength } from "@/lib/html";
import {
  QUARTILE_OPTIONS,
  WOS_INDEX_OPTIONS,
  ABDC_OPTIONS,
  OA_OPTIONS,
  FREQUENCY_OPTIONS,
  METRIC_BOUNDS,
} from "@/constants/journal-metrics";
import type { JournalWithAuthor } from "@/types/cards";
import { InfoTooltip } from "@/components/ui/InfoTooltip";
import {
  JOURNAL_TITLE_TIP,
  JOURNAL_ISSN_TIP,
  JOURNAL_PRINT_ISSN_TIP,
  JOURNAL_ELECTRONIC_ISSN_TIP,
  JOURNAL_IMPACT_FACTOR_TIP,
  JOURNAL_SCOPUS_QUARTILE_TIP,
  JOURNAL_ABDC_RANKING_TIP,
  JOURNAL_WOS_INDEX_TIP,
  JOURNAL_WOS_QUARTILE_TIP,
  JOURNAL_SJR_QUARTILE_TIP,
  JOURNAL_SJR_SCORE_TIP,
  JOURNAL_CITESCORE_TIP,
  JOURNAL_PUBLISHER_TIP,
  JOURNAL_WEBSITE_TIP,
  JOURNAL_ABOUT_TIP,
  JOURNAL_SUBJECT_AREA_TIP,
  JOURNAL_FREQUENCY_TIP,
  JOURNAL_OPEN_ACCESS_TIP,
  JOURNAL_ANONYMOUS_TIP,
} from "@/constants/tooltips";

export type JournalFormValues = {
  title: string;
  issn: string;
  printIssn: string;
  electronicIssn: string;
  impactFactor: string;
  scopusQuartile: string;
  abdcRanking: string;
  wosIndex: string;
  wosQuartile: string;
  sjrQuartile: string;
  sjrScore: string;
  citeScore: string;
  publisher: string;
  website: string;
  about: string;
  subjectArea: string;
  frequency: string;
  openAccess: string;
  isAnonymous: boolean;
};

export default function JournalForm({
  mode,
  journalId,
  initialValues,
}: {
  mode: "create" | "edit";
  journalId?: string;
  initialValues?: Partial<JournalFormValues>;
}) {
  const router = useRouter();
  const initial = {
    title: initialValues?.title ?? "",
    issn: initialValues?.issn ?? "",
    printIssn: initialValues?.printIssn ?? "",
    electronicIssn: initialValues?.electronicIssn ?? "",
    impactFactor: initialValues?.impactFactor ?? "",
    scopusQuartile: initialValues?.scopusQuartile ?? "",
    abdcRanking: initialValues?.abdcRanking ?? "",
    wosIndex: initialValues?.wosIndex ?? "",
    wosQuartile: initialValues?.wosQuartile ?? "",
    sjrQuartile: initialValues?.sjrQuartile ?? "",
    sjrScore: initialValues?.sjrScore ?? "",
    citeScore: initialValues?.citeScore ?? "",
    publisher: initialValues?.publisher ?? "",
    website: initialValues?.website ?? "",
    about: initialValues?.about ?? "",
    subjectArea: initialValues?.subjectArea ?? "",
    frequency: initialValues?.frequency ?? "",
    openAccess: initialValues?.openAccess ?? "UNKNOWN",
    isAnonymous: initialValues?.isAnonymous ?? false,
  };

  const draftKey = mode === "edit" ? null : "draft_journal_create";
  const [draftFields, updateDraftField, resetDraft] = useFormDraft(
    draftKey,
    initial,
  );
  const queryClient = useQueryClient();

  const { submitting, submit } = useFormSubmit(mode !== "edit" ? resetDraft : undefined, {
    resetOnSuccess: mode !== "edit",
    successMessage:
      mode === "create"
        ? "Journal added successfully!"
        : "Journal updated successfully!",
    errorMessage:
      mode === "create"
        ? "Failed to add journal."
        : "Failed to update journal.",
    onSuccess: (response) => {
      if (response.success && response.data) {
        const data = response.data as JournalWithAuthor;
        upsertToList<JournalWithAuthor>(queryClient, ["journals"], data, mode);
        router.push(`/journal-finder/${data.id}`);
      }
    },
  });

  const isAboutOverLimit =
    getRichTextLength(draftFields.about ?? "") > MAX_JOURNAL_DESCRIPTION;
  const isFormOverLimit = isAboutOverLimit;

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (isFormOverLimit) return;

    const formData = new FormData(e.currentTarget);

    await submit(() => {
      if (mode === "edit" && journalId) {
        return updateJournal(formData, journalId);
      } else {
        return createJournal(formData);
      }
    });
  }

  return (
    <form
      onSubmit={onSubmit}
      className="sb-surface-strong flex flex-col gap-5 p-4 sm:p-6 md:p-10"
    >
      <CautionNote />
      <div>
        <label className="sb-label inline-flex items-center gap-1.5">
          Journal Name
          <InfoTooltip message={JOURNAL_TITLE_TIP} />
        </label>
        <input
          name="title"
          placeholder="e.g., Journal of Financial Economics"
          className="sb-input"
          required
          maxLength={MAX_JOURNAL_TITLE}
          value={draftFields.title}
          onChange={(e) => updateDraftField("title", e.target.value)}
        />
        <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          {draftFields.title.length}/{MAX_JOURNAL_TITLE} characters
        </div>
      </div>

      <div>
        <div className="flex items-center gap-1.5 mb-1">
          <label className="sb-label">Subject Area</label>
          <InfoTooltip message={JOURNAL_SUBJECT_AREA_TIP} />
        </div>
        <input
          name="subjectArea"
          placeholder="e.g., Financial Econometrics"
          className="sb-input"
          maxLength={MAX_JOURNAL_SUBJECT_AREA}
          value={draftFields.subjectArea}
          onChange={(e) => updateDraftField("subjectArea", e.target.value)}
        />
        <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          {draftFields.subjectArea.length}/{MAX_JOURNAL_SUBJECT_AREA} characters
        </div>
      </div>

      <div>
        <label className="sb-label inline-flex items-center gap-1.5">
          ISSN-L
          <InfoTooltip message={JOURNAL_ISSN_TIP} />
        </label>
        <input
          name="issn"
          placeholder="e.g., 0304-405X"
          className="sb-input"
          maxLength={MAX_JOURNAL_ISSN}
          value={draftFields.issn}
          onChange={(e) => updateDraftField("issn", e.target.value)}
        />
        <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          {draftFields.issn.length}/{MAX_JOURNAL_ISSN} characters
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label className="sb-label inline-flex items-center gap-1.5">
            Print ISSN
            <InfoTooltip message={JOURNAL_PRINT_ISSN_TIP} />
          </label>
          <input
            name="printIssn"
            placeholder="e.g., 0022-538X"
            className="sb-input"
            maxLength={MAX_JOURNAL_ISSN}
            value={draftFields.printIssn}
            onChange={(e) => updateDraftField("printIssn", e.target.value)}
          />
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {draftFields.printIssn.length}/{MAX_JOURNAL_ISSN} characters
          </div>
        </div>
        <div>
          <label className="sb-label inline-flex items-center gap-1.5">
            Electronic ISSN
            <InfoTooltip message={JOURNAL_ELECTRONIC_ISSN_TIP} />
          </label>
          <input
            name="electronicIssn"
            placeholder="e.g., 1098-5514"
            className="sb-input"
            maxLength={MAX_JOURNAL_ISSN}
            value={draftFields.electronicIssn}
            onChange={(e) => updateDraftField("electronicIssn", e.target.value)}
          />
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {draftFields.electronicIssn.length}/{MAX_JOURNAL_ISSN} characters
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="sb-label inline-flex items-center gap-1.5">
            WoS Index
            <InfoTooltip message={JOURNAL_WOS_INDEX_TIP} />
          </label>
          <Select
            name="wosIndex"
            value={draftFields.wosIndex}
            onChange={(e) => updateDraftField("wosIndex", e.target.value)}
            className="sb-select"
          >
            {WOS_INDEX_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <label className="sb-label inline-flex items-center gap-1.5">
            WoS Quartile
            <InfoTooltip message={JOURNAL_WOS_QUARTILE_TIP} />
          </label>
          <Select
            name="wosQuartile"
            value={draftFields.wosQuartile}
            onChange={(e) => updateDraftField("wosQuartile", e.target.value)}
            className="sb-select"
          >
            {QUARTILE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </Select>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="sb-label inline-flex items-center gap-1.5">
            Scopus Quartile
            <InfoTooltip message={JOURNAL_SCOPUS_QUARTILE_TIP} />
          </label>
          <Select
            name="scopusQuartile"
            value={draftFields.scopusQuartile}
            onChange={(e) => updateDraftField("scopusQuartile", e.target.value)}
            className="sb-select"
          >
            {QUARTILE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <label className="sb-label inline-flex items-center gap-1.5">
            ABDC Ranking
            <InfoTooltip message={JOURNAL_ABDC_RANKING_TIP} />
          </label>
          <Select
            name="abdcRanking"
            value={draftFields.abdcRanking}
            onChange={(e) => updateDraftField("abdcRanking", e.target.value)}
            className="sb-select"
          >
            {ABDC_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </Select>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="sb-label inline-flex items-center gap-1.5">
            SJR Quartile
            <InfoTooltip message={JOURNAL_SJR_QUARTILE_TIP} />
          </label>
          <Select
            name="sjrQuartile"
            value={draftFields.sjrQuartile}
            onChange={(e) => updateDraftField("sjrQuartile", e.target.value)}
            className="sb-select"
          >
            {QUARTILE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <label className="sb-label inline-flex items-center gap-1.5">
            SJR Score
            <InfoTooltip message={JOURNAL_SJR_SCORE_TIP} />
          </label>
          <input
            name="sjrScore"
            type="number"
            min={METRIC_BOUNDS.sjrScore.min}
            max={METRIC_BOUNDS.sjrScore.max}
            step="0.001"
            inputMode="decimal"
            placeholder="e.g., 2.456"
            className="sb-input"
            value={draftFields.sjrScore}
            onChange={(e) =>
              updateDraftField(
                "sjrScore",
                e.target.value.slice(0, METRIC_BOUNDS.sjrScore.maxLength),
              )
            }
          />
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {draftFields.sjrScore.length}/{METRIC_BOUNDS.sjrScore.maxLength}{" "}
            characters
          </div>
        </div>
        <div>
          <label className="sb-label inline-flex items-center gap-1.5">
            CiteScore
            <InfoTooltip message={JOURNAL_CITESCORE_TIP} />
          </label>
          <input
            name="citeScore"
            type="number"
            min={METRIC_BOUNDS.citeScore.min}
            max={METRIC_BOUNDS.citeScore.max}
            step="0.1"
            inputMode="decimal"
            placeholder="e.g., 6.3"
            className="sb-input"
            value={draftFields.citeScore}
            onChange={(e) =>
              updateDraftField(
                "citeScore",
                e.target.value.slice(0, METRIC_BOUNDS.citeScore.maxLength),
              )
            }
          />
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {draftFields.citeScore.length}/{METRIC_BOUNDS.citeScore.maxLength}{" "}
            characters
          </div>
        </div>

        <div>
          <label className="sb-label inline-flex items-center gap-1.5">
            Impact Factor
            <InfoTooltip message={JOURNAL_IMPACT_FACTOR_TIP} />
          </label>
          <input
            name="impactFactor"
            type="number"
            min={METRIC_BOUNDS.impactFactor.min}
            max={METRIC_BOUNDS.impactFactor.max}
            step="0.001"
            inputMode="decimal"
            placeholder="e.g., 5.467"
            className="sb-input"
            value={draftFields.impactFactor}
            onChange={(e) =>
              updateDraftField(
                "impactFactor",
                e.target.value.slice(0, METRIC_BOUNDS.impactFactor.maxLength),
              )
            }
          />
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {draftFields.impactFactor.length}/
            {METRIC_BOUNDS.impactFactor.maxLength} characters
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <div className="flex items-center gap-1.5 mb-1">
            <label className="sb-label">Open Access Status</label>
            <InfoTooltip message={JOURNAL_OPEN_ACCESS_TIP} />
          </div>
          <Select
            name="openAccess"
            value={draftFields.openAccess}
            onChange={(e) => updateDraftField("openAccess", e.target.value)}
            className="sb-select"
          >
            {OA_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <div className="flex items-center gap-1.5 mb-1">
            <label className="sb-label">Frequency</label>
            <InfoTooltip message={JOURNAL_FREQUENCY_TIP} />
          </div>
          <Select
            name="frequency"
            className="sb-select"
            value={
              FREQUENCY_OPTIONS.some(
                (opt) => opt.value === draftFields.frequency,
              )
                ? draftFields.frequency
                : draftFields.frequency
                  ? "__legacy__"
                  : ""
            }
            onChange={(e) =>
              updateDraftField(
                "frequency",
                e.target.value === "__legacy__"
                  ? draftFields.frequency
                  : e.target.value,
              )
            }
          >
            {FREQUENCY_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
            {/* Legacy free-text rows stay readable/editable without data loss. */}
            {draftFields.frequency &&
              !FREQUENCY_OPTIONS.some(
                (opt) => opt.value === draftFields.frequency,
              ) && (
                <option value="__legacy__">
                  {draftFields.frequency} (legacy)
                </option>
              )}
          </Select>
        </div>
      </div>

      <div>
        <label className="sb-label inline-flex items-center gap-1.5">
          Publisher
          <InfoTooltip message={JOURNAL_PUBLISHER_TIP} />
        </label>
        <input
          name="publisher"
          placeholder="e.g., Elsevier"
          className="sb-input"
          maxLength={MAX_JOURNAL_PUBLISHER}
          value={draftFields.publisher}
          onChange={(e) => updateDraftField("publisher", e.target.value)}
        />
        <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          {draftFields.publisher.length}/{MAX_JOURNAL_PUBLISHER} characters
        </div>
      </div>

      <div>
        <label className="sb-label inline-flex items-center gap-1.5">
          Website
          <InfoTooltip message={JOURNAL_WEBSITE_TIP} />
        </label>
        <input
          name="website"
          type="url"
          pattern="https?://.+"
          placeholder="https://www.sciencedirect.com/journal/..."
          className="sb-input"
          maxLength={MAX_JOURNAL_WEBSITE}
          value={draftFields.website}
          onChange={(e) => updateDraftField("website", e.target.value)}
        />
        <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          {draftFields.website.length}/{MAX_JOURNAL_WEBSITE} characters
        </div>
      </div>

      <div>
        <label className="sb-label inline-flex items-center gap-1.5">
          About
          <InfoTooltip message={JOURNAL_ABOUT_TIP} />
        </label>
        <Editor
          value={draftFields.about}
          onChange={(data) => updateDraftField("about", data)}
          maxLength={MAX_JOURNAL_DESCRIPTION}
        />
        <input type="hidden" name="about" value={draftFields.about} />
      </div>

      <label className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-800/40">
        <input
          type="checkbox"
          name="isAnonymous"
          checked={draftFields.isAnonymous}
          onChange={(e) => updateDraftField("isAnonymous", e.target.checked)}
          className="mt-1 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
        />
        <span>
          <span className="block text-sm font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5">
            Post anonymously
            <InfoTooltip message={JOURNAL_ANONYMOUS_TIP} />
          </span>
          <span className="block text-xs text-slate-500 dark:text-slate-400">
            Other scholars will see the journal, but your name will stay hidden.
          </span>
        </span>
      </label>

      <div className="mt-2 flex justify-end gap-3">
        <FormCancelButton />
        <SubmitBtnWithAuth
          className="sb-button-accent"
          disabled={submitting || isFormOverLimit}
          loadingText={mode === "edit" ? "Saving..." : "Adding..."}
        >
          {mode === "edit" ? "Save Changes" : "Add Journal"}
        </SubmitBtnWithAuth>
      </div>
    </form>
  );
}
