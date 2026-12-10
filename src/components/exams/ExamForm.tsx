"use client";

import { Select } from "@/components/ui/Select";
import { useRouter } from "next/navigation";
import { createExam, updateExam } from "@/app/actions/exams";
import { SubmitBtnWithAuth } from "@/components/ui/SubmitBtnWithAuth";
import { useFormDraft } from "@/hooks/useFormDraft";
import { useFormSubmit } from "@/hooks/useFormSubmit";
import { Editor } from "@/components/ui/Editor";
import { FormCancelButton } from "@/components/ui/FormCancelButton";
import { useQueryClient } from "@tanstack/react-query";
import { upsertToList } from "@/utils/cacheMutation";
import { CautionNote } from "@/components/ui/CautionNote";
import {
  MAX_EXAM_TITLE,
  MAX_EXAM_CATEGORY,
  MAX_EXAM_CONDUCTING_BODY,
  MAX_EXAM_SESSION,
  MAX_EXAM_DESCRIPTION,
  MAX_EXAM_NOTIFICATION_LINK,
  MAX_EXAM_CHECK_OR_APPLY_LINK,
} from "@/lib/constants";
import { getRichTextLength } from "@/lib/html";
import type { ExamWithAuthor } from "@/types/cards";
import { FieldLabel } from "@/components/ui/FieldLabel";
import { TextField } from "@/components/ui/TextField";
import {
  EXAM_POST_TYPE_OPTIONS,
  getExamPostTypeMeta,
} from "@/lib/exams/post-types";
import { examHref } from "@/lib/exams/routes";
import {
  EXAM_POST_TYPE_TIP,
  EXAM_TITLE_TIP,
  EXAM_DEADLINE_TIP,
  EXAM_CATEGORY_TIP,
  EXAM_CONDUCTING_BODY_TIP,
  EXAM_SESSION_TIP,
  EXAM_DESCRIPTION_TIP,
  EXAM_NOTIFICATION_LINK_TIP,
  EXAM_CHECK_OR_APPLY_LINK_TIP,
} from "@/constants/tooltips";

export type ExamFormValues = {
  title: string;
  postType: string;
  category: string;
  conductingBody: string;
  session: string;
  deadline: string;
  description: string;
  notificationLink: string;
  checkOrApplyLink: string;
};

export default function ExamForm({
  mode,
  examId,
  initialValues,
}: {
  mode: "create" | "edit";
  examId?: string;
  initialValues?: Partial<ExamFormValues>;
}) {
  const router = useRouter();
  const initial = {
    title: initialValues?.title ?? "",
    postType: initialValues?.postType ?? "EXAM_NOTIFICATION",
    category: initialValues?.category ?? "",
    conductingBody: initialValues?.conductingBody ?? "",
    session: initialValues?.session ?? "",
    deadline: initialValues?.deadline ?? "",
    description: initialValues?.description ?? "",
    notificationLink: initialValues?.notificationLink ?? "",
    checkOrApplyLink: initialValues?.checkOrApplyLink ?? "",
  };

  const draftKey = mode === "edit" ? null : "draft_exam_create";
  const [draftFields, updateDraftField, resetDraft] = useFormDraft(
    draftKey,
    initial,
  );
  const queryClient = useQueryClient();
  const meta = getExamPostTypeMeta(draftFields.postType);

  const { submitting, submit } = useFormSubmit(
    mode !== "edit" ? resetDraft : undefined,
    {
      resetOnSuccess: mode !== "edit",
      successMessage:
        mode === "create"
          ? "Exam post published successfully!"
          : "Exam post updated successfully!",
      errorMessage:
        mode === "create"
          ? "Failed to publish exam post."
          : "Failed to update exam post.",
      onSuccess: (response) => {
        if (response.success && response.data) {
          const data = response.data as ExamWithAuthor;
          upsertToList<ExamWithAuthor>(
            queryClient,
            ["exams"],
            data,
            mode,
          );
          router.push(examHref(data.id));
        }
      },
    },
  );

  const isDescriptionOverLimit =
    getRichTextLength(draftFields.description) > MAX_EXAM_DESCRIPTION;
  const isFormOverLimit = isDescriptionOverLimit;

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (isFormOverLimit) return;

    const formData = new FormData(e.currentTarget);

    await submit(() => {
      if (mode === "edit" && examId) {
        return updateExam(formData, examId);
      } else {
        return createExam(formData);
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
        id="exam-title"
        name="title"
        label="Title"
        tip={EXAM_TITLE_TIP}
        maxLength={MAX_EXAM_TITLE}
        placeholder="e.g., UGC NET June 2026 Admit Card Released"
        required
        value={draftFields.title}
        onValueChange={(value) => updateDraftField("title", value)}
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <FieldLabel htmlFor="exam-post-type" tip={EXAM_POST_TYPE_TIP}>
            Post Type
          </FieldLabel>
          <Select
            id="exam-post-type"
            name="postType"
            className="sb-select"
            required
            value={draftFields.postType}
            onChange={(e) => updateDraftField("postType", e.target.value)}
          >
            {EXAM_POST_TYPE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
        </div>
        {meta.deadlineMode !== "none" && (
          <div>
            <FieldLabel
              htmlFor="exam-deadline"
              optional={meta.deadlineMode === "optional"}
              tip={EXAM_DEADLINE_TIP}
            >
              {meta.deadlineFieldLabel ?? "Last Date"}
            </FieldLabel>
            <input
              id="exam-deadline"
              type="date"
              name="deadline"
              className="sb-input"
              required={meta.deadlineMode === "required"}
              value={draftFields.deadline}
              onChange={(e) => updateDraftField("deadline", e.target.value)}
            />
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <TextField
          id="exam-category"
          name="category"
          label="Category"
          optional
          tip={EXAM_CATEGORY_TIP}
          maxLength={MAX_EXAM_CATEGORY}
          placeholder="e.g., NET, JRF, SET, GATE"
          value={draftFields.category}
          onValueChange={(value) => updateDraftField("category", value)}
        />
        <TextField
          id="exam-conducting-body"
          name="conductingBody"
          label="Conducting Body"
          optional
          tip={EXAM_CONDUCTING_BODY_TIP}
          maxLength={MAX_EXAM_CONDUCTING_BODY}
          placeholder="e.g., UGC, NTA, CBSE"
          value={draftFields.conductingBody}
          onValueChange={(value) => updateDraftField("conductingBody", value)}
        />
      </div>

      <TextField
        id="exam-session"
        name="session"
        label="Session"
        optional
        tip={EXAM_SESSION_TIP}
        maxLength={MAX_EXAM_SESSION}
        placeholder="e.g., June 2026, December 2026"
        value={draftFields.session}
        onValueChange={(value) => updateDraftField("session", value)}
      />

      <div>
        <FieldLabel tip={EXAM_DESCRIPTION_TIP}>Description / Details</FieldLabel>
        <Editor
          value={draftFields.description}
          onChange={(data) => updateDraftField("description", data)}
          maxLength={MAX_EXAM_DESCRIPTION}
        />
        <input
          type="hidden"
          name="description"
          value={draftFields.description}
        />
      </div>

      <TextField
        id="exam-notification-link"
        type="url"
        pattern="https?://.+"
        name="notificationLink"
        label="Official Notification URL"
        optional
        tip={EXAM_NOTIFICATION_LINK_TIP}
        placeholder="https://ugc.ac.in/notification.pdf"
        maxLength={MAX_EXAM_NOTIFICATION_LINK}
        value={draftFields.notificationLink}
        onValueChange={(value) => updateDraftField("notificationLink", value)}
      />

      <TextField
        id="exam-check-or-apply-link"
        type="url"
        pattern="https?://.+"
        name="checkOrApplyLink"
        label={meta.actionFieldLabel}
        optional
        tip={EXAM_CHECK_OR_APPLY_LINK_TIP}
        placeholder={meta.actionPlaceholder}
        maxLength={MAX_EXAM_CHECK_OR_APPLY_LINK}
        value={draftFields.checkOrApplyLink}
        onValueChange={(value) => updateDraftField("checkOrApplyLink", value)}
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
