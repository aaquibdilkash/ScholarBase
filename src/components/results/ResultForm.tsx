"use client";
import { Select } from "@/components/ui/Select";

import { useRouter } from "next/navigation";
import { createResult, updateResult } from "@/app/actions/results";
import { SubmitBtnWithAuth } from "@/components/ui/SubmitBtnWithAuth";
import { useFormDraft } from "@/hooks/useFormDraft";
import { useFormSubmit } from "@/hooks/useFormSubmit";
import { Editor } from "@/components/ui/Editor";
import { FormCancelButton } from "@/components/ui/FormCancelButton";
import { useQueryClient } from "@tanstack/react-query";
import { upsertToList } from "@/utils/cacheMutation";
import { CautionNote } from "@/components/ui/CautionNote";
import {
  MAX_RESULT_TITLE,
  MAX_RESULT_CATEGORY,
  MAX_RESULT_CONDUCTING_BODY,
  MAX_RESULT_SESSION,
  MAX_RESULT_DESCRIPTION,
  MAX_RESULT_NOTIFICATION_LINK,
  MAX_RESULT_CHECK_OR_APPLY_LINK,
} from "@/lib/constants";
import { getRichTextLength } from "@/lib/html";
import type { ResultWithAuthor } from "@/types/cards";
import { FieldLabel } from "@/components/ui/FieldLabel";
import { TextField } from "@/components/ui/TextField";
import {
  RESULT_KIND_OPTIONS,
  RESULT_OUTCOME_OPTIONS,
  isExamNotification,
} from "@/lib/results/entry-types";
import { resultHref } from "@/lib/results/routes";
import {
  RESULT_KIND_TIP,
  RESULT_TITLE_TIP,
  RESULT_TYPE_TIP,
  RESULT_DEADLINE_TIP,
  RESULT_CATEGORY_TIP,
  RESULT_CONDUCTING_BODY_TIP,
  RESULT_SESSION_TIP,
  RESULT_DESCRIPTION_TIP,
  RESULT_NOTIFICATION_LINK_TIP,
  RESULT_CHECK_OR_APPLY_LINK_TIP,
} from "@/constants/tooltips";

export type ResultFormValues = {
  title: string;
  kind: string;
  type: string;
  category: string;
  conductingBody: string;
  session: string;
  deadline: string;
  description: string;
  notificationLink: string;
  checkOrApplyLink: string;
};

export default function ResultForm({
  mode,
  resultId,
  initialValues,
}: {
  mode: "create" | "edit";
  resultId?: string;
  initialValues?: Partial<ResultFormValues>;
}) {
  const router = useRouter();
  const initial = {
    title: initialValues?.title ?? "",
    kind: initialValues?.kind ?? "RESULT_NOTIFICATION",
    type: initialValues?.type ?? "EXAM",
    category: initialValues?.category ?? "",
    conductingBody: initialValues?.conductingBody ?? "",
    session: initialValues?.session ?? "",
    deadline: initialValues?.deadline ?? "",
    description: initialValues?.description ?? "",
    notificationLink: initialValues?.notificationLink ?? "",
    checkOrApplyLink: initialValues?.checkOrApplyLink ?? "",
  };

  const draftKey = mode === "edit" ? null : "draft_result_create";
  const [draftFields, updateDraftField, resetDraft] = useFormDraft(
    draftKey,
    initial
  );
  const queryClient = useQueryClient();
  const examNotification = isExamNotification(draftFields.kind);

  const { submitting, submit } = useFormSubmit(
    mode !== "edit" ? resetDraft : undefined,
    {
      resetOnSuccess: mode !== "edit",
      successMessage:
        mode === "create"
          ? "Exam / result published successfully!"
          : "Exam / result updated successfully!",
      errorMessage:
        mode === "create"
          ? "Failed to publish exam / result."
          : "Failed to update exam / result.",
      onSuccess: (response) => {
        if (response.success && response.data) {
          const data = response.data as ResultWithAuthor;
          upsertToList<ResultWithAuthor>(
            queryClient,
            ["results"],
            data,
            mode,
          );
          router.push(resultHref(data.id));
        }
      },
    },
  );

  const isDescriptionOverLimit =
    getRichTextLength(draftFields.description) > MAX_RESULT_DESCRIPTION;
  const isFormOverLimit = isDescriptionOverLimit;

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (isFormOverLimit) return;

    const formData = new FormData(e.currentTarget);

    await submit(() => {
      if (mode === "edit" && resultId) {
        return updateResult(formData, resultId);
      } else {
        return createResult(formData);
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
        id="result-title"
        name="title"
        label="Title"
        tip={RESULT_TITLE_TIP}
        maxLength={MAX_RESULT_TITLE}
        placeholder="e.g., UGC NET June 2024 Results Declared"
        required
        value={draftFields.title}
        onValueChange={(value) => updateDraftField("title", value)}
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <FieldLabel tip={RESULT_KIND_TIP}>Post Type</FieldLabel>
          <Select
            name="kind"
            className="sb-select"
            required
            value={draftFields.kind}
            onChange={(e) => updateDraftField("kind", e.target.value)}
          >
            {RESULT_KIND_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
        </div>
        {examNotification ? (
          <div>
            <FieldLabel tip={RESULT_DEADLINE_TIP}>Last Date to Apply</FieldLabel>
            <input
              type="date"
              name="deadline"
              className="sb-input"
              required
              value={draftFields.deadline}
              onChange={(e) => updateDraftField("deadline", e.target.value)}
            />
          </div>
        ) : (
          <div>
            <FieldLabel tip={RESULT_TYPE_TIP}>Result Type</FieldLabel>
            <Select
              name="type"
              className="sb-select"
              required
              value={draftFields.type}
              onChange={(e) => updateDraftField("type", e.target.value)}
            >
              {RESULT_OUTCOME_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <TextField
          id="result-category"
          name="category"
          label="Category"
          optional
          tip={RESULT_CATEGORY_TIP}
          maxLength={MAX_RESULT_CATEGORY}
          placeholder="e.g., NET, JRF, SET, GATE"
          value={draftFields.category}
          onValueChange={(value) => updateDraftField("category", value)}
        />
        <TextField
          id="result-conducting-body"
          name="conductingBody"
          label="Conducting Body"
          optional
          tip={RESULT_CONDUCTING_BODY_TIP}
          maxLength={MAX_RESULT_CONDUCTING_BODY}
          placeholder="e.g., UGC, NTA, CBSE"
          value={draftFields.conductingBody}
          onValueChange={(value) => updateDraftField("conductingBody", value)}
        />
      </div>

      <TextField
        id="result-session"
        name="session"
        label="Session"
        optional
        tip={RESULT_SESSION_TIP}
        maxLength={MAX_RESULT_SESSION}
        placeholder="e.g., June 2024, December 2024"
        value={draftFields.session}
        onValueChange={(value) => updateDraftField("session", value)}
      />

      <div>
        <FieldLabel tip={RESULT_DESCRIPTION_TIP}>Description / Details</FieldLabel>
        <Editor
          value={draftFields.description}
          onChange={(data) => updateDraftField("description", data)}
          maxLength={MAX_RESULT_DESCRIPTION}
        />
        <input
          type="hidden"
          name="description"
          value={draftFields.description}
        />
      </div>

      <TextField
        id="result-notification-link"
        type="url"
        pattern="https?://.+"
        name="notificationLink"
        label="Official Notification URL"
        optional
        tip={RESULT_NOTIFICATION_LINK_TIP}
        placeholder="https://ugc.ac.in/notification.pdf"
        maxLength={MAX_RESULT_NOTIFICATION_LINK}
        value={draftFields.notificationLink}
        onValueChange={(value) => updateDraftField("notificationLink", value)}
      />

      <TextField
        id="result-check-or-apply-link"
        type="url"
        pattern="https?://.+"
        name="checkOrApplyLink"
        label={
          examNotification
            ? "Apply / Check Details URL"
            : "Result / Outcome URL"
        }
        optional
        tip={RESULT_CHECK_OR_APPLY_LINK_TIP}
        placeholder={
          examNotification
            ? "https://nta.ac.in/apply"
            : "https://ntaresults.nic.in/..."
        }
        maxLength={MAX_RESULT_CHECK_OR_APPLY_LINK}
        value={draftFields.checkOrApplyLink}
        onValueChange={(value) =>
          updateDraftField("checkOrApplyLink", value)
        }
      />

      <div className="mt-2 flex justify-end gap-3">
        <FormCancelButton />
        <SubmitBtnWithAuth
          className="sb-button-accent"
          loadingText={mode === "edit" ? "Saving..." : "Publishing..."}
          disabled={submitting || isFormOverLimit}
        >
          {mode === "edit" ? "Save Changes" : "Publish"}
        </SubmitBtnWithAuth>
      </div>
    </form>
  );
}
