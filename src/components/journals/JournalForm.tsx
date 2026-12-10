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
import { FieldLabel } from "@/components/ui/FieldLabel";
import { TextField } from "@/components/ui/TextField";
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
      <TextField
        id="journal-title"
        name="title"
        label="Journal Name"
        tip={JOURNAL_TITLE_TIP}
        maxLength={MAX_JOURNAL_TITLE}
        placeholder="e.g., Journal of Financial Economics"
        required
        value={draftFields.title}
        onValueChange={(value) => updateDraftField("title", value)}
      />

      <TextField
        id="journal-subject-area"
        name="subjectArea"
        label="Subject Area"
        optional
        tip={JOURNAL_SUBJECT_AREA_TIP}
        maxLength={MAX_JOURNAL_SUBJECT_AREA}
        placeholder="e.g., Financial Econometrics"
        value={draftFields.subjectArea}
        onValueChange={(value) => updateDraftField("subjectArea", value)}
      />

      <TextField
        id="journal-issn"
        name="issn"
        label="ISSN-L"
        optional
        tip={JOURNAL_ISSN_TIP}
        maxLength={MAX_JOURNAL_ISSN}
        placeholder="e.g., 0304-405X"
        value={draftFields.issn}
        onValueChange={(value) => updateDraftField("issn", value)}
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <TextField
          id="journal-print-issn"
          name="printIssn"
          label="Print ISSN"
          optional
          tip={JOURNAL_PRINT_ISSN_TIP}
          maxLength={MAX_JOURNAL_ISSN}
          placeholder="e.g., 0022-538X"
          value={draftFields.printIssn}
          onValueChange={(value) => updateDraftField("printIssn", value)}
        />
        <TextField
          id="journal-electronic-issn"
          name="electronicIssn"
          label="Electronic ISSN"
          optional
          tip={JOURNAL_ELECTRONIC_ISSN_TIP}
          maxLength={MAX_JOURNAL_ISSN}
          placeholder="e.g., 1098-5514"
          value={draftFields.electronicIssn}
          onValueChange={(value) => updateDraftField("electronicIssn", value)}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <FieldLabel optional tip={JOURNAL_WOS_INDEX_TIP}>
            WoS Index
          </FieldLabel>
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
          <FieldLabel optional tip={JOURNAL_WOS_QUARTILE_TIP}>
            WoS Quartile
          </FieldLabel>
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
          <FieldLabel optional tip={JOURNAL_SCOPUS_QUARTILE_TIP}>
            Scopus Quartile
          </FieldLabel>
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
          <FieldLabel optional tip={JOURNAL_ABDC_RANKING_TIP}>
            ABDC Ranking
          </FieldLabel>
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
          <FieldLabel optional tip={JOURNAL_SJR_QUARTILE_TIP}>
            SJR Quartile
          </FieldLabel>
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
        <TextField
          id="journal-sjr-score"
          name="sjrScore"
          label="SJR Score"
          optional
          tip={JOURNAL_SJR_SCORE_TIP}
          maxLength={METRIC_BOUNDS.sjrScore.maxLength}
          type="number"
          min={METRIC_BOUNDS.sjrScore.min}
          max={METRIC_BOUNDS.sjrScore.max}
          step="0.001"
          inputMode="decimal"
          placeholder="e.g., 2.456"
          value={draftFields.sjrScore}
          onValueChange={(value) => updateDraftField("sjrScore", value)}
        />
        <TextField
          id="journal-citescore"
          name="citeScore"
          label="CiteScore"
          optional
          tip={JOURNAL_CITESCORE_TIP}
          maxLength={METRIC_BOUNDS.citeScore.maxLength}
          type="number"
          min={METRIC_BOUNDS.citeScore.min}
          max={METRIC_BOUNDS.citeScore.max}
          step="0.1"
          inputMode="decimal"
          placeholder="e.g., 6.3"
          value={draftFields.citeScore}
          onValueChange={(value) => updateDraftField("citeScore", value)}
        />

        <TextField
          id="journal-impact-factor"
          name="impactFactor"
          label="Impact Factor"
          optional
          tip={JOURNAL_IMPACT_FACTOR_TIP}
          maxLength={METRIC_BOUNDS.impactFactor.maxLength}
          type="number"
          min={METRIC_BOUNDS.impactFactor.min}
          max={METRIC_BOUNDS.impactFactor.max}
          step="0.001"
          inputMode="decimal"
          placeholder="e.g., 5.467"
          value={draftFields.impactFactor}
          onValueChange={(value) => updateDraftField("impactFactor", value)}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <FieldLabel optional tip={JOURNAL_OPEN_ACCESS_TIP}>
            Open Access Status
          </FieldLabel>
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
          <FieldLabel optional tip={JOURNAL_FREQUENCY_TIP}>
            Frequency
          </FieldLabel>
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

      <TextField
        id="journal-publisher"
        name="publisher"
        label="Publisher"
        optional
        tip={JOURNAL_PUBLISHER_TIP}
        maxLength={MAX_JOURNAL_PUBLISHER}
        placeholder="e.g., Elsevier"
        value={draftFields.publisher}
        onValueChange={(value) => updateDraftField("publisher", value)}
      />

      <TextField
        id="journal-website"
        name="website"
        label="Website"
        optional
        tip={JOURNAL_WEBSITE_TIP}
        maxLength={MAX_JOURNAL_WEBSITE}
        type="url"
        pattern="https?://.+"
        placeholder="https://www.sciencedirect.com/journal/..."
        value={draftFields.website}
        onValueChange={(value) => updateDraftField("website", value)}
      />

      <div>
        <FieldLabel optional tip={JOURNAL_ABOUT_TIP}>
          About
        </FieldLabel>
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
