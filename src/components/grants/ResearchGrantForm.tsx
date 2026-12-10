"use client";

import { useRouter } from "next/navigation";
import { createResearchGrant, updateResearchGrant } from "@/app/actions/grants";
import { useQueryClient } from "@tanstack/react-query";
import { SubmitBtnWithAuth } from "@/components/ui/SubmitBtnWithAuth";
import { useFormDraft } from "@/hooks/useFormDraft";
import { useFormSubmit } from "@/hooks/useFormSubmit";
import { Editor } from "@/components/ui/Editor";
import { FormCancelButton } from "@/components/ui/FormCancelButton";
import { upsertToList } from "@/utils/cacheMutation";
import { CautionNote } from "@/components/ui/CautionNote";
import type { ResearchGrantWithAuthor } from "@/types/cards";
import { FieldLabel } from "@/components/ui/FieldLabel";
import { TextField } from "@/components/ui/TextField";
import {
  GRANT_TITLE_TIP,
  GRANT_AMOUNT_TIP,
  GRANT_APPLY_LINK_TIP,
  GRANT_INFO_LINK_TIP,
  GRANT_DESCRIPTION_TIP,
  GRANT_DEADLINE_TIP,
  GRANT_DEADLINE_LABEL_TIP,
  GRANT_ELIGIBILITY_TIP,
} from "@/constants/tooltips";

import {
  MAX_RESEARCH_GRANT_TITLE,
  MAX_RESEARCH_GRANT_AMOUNT,
  MAX_RESEARCH_GRANT_DESCRIPTION,
  MAX_RESEARCH_GRANT_APPLY_LINK,
  MAX_RESEARCH_GRANT_INFO_LINK,
  MAX_RESEARCH_GRANT_DEADLINE_LABEL,
  MAX_RESEARCH_GRANT_ELIGIBILITY,
} from "@/lib/constants";
import { getRichTextLength } from "@/lib/html";

export type ResearchGrantFormValues = {
  title: string;
  amount: string;
  description: string;
  applyLink: string;
  infoLink: string;
  /** `YYYY-MM-DD` for the date input. */
  deadline: string;
  deadlineLabel: string;
  eligibility: string;
};

export default function ResearchGrantForm({
  mode,
  grantId,
  initialValues,
}: {
  mode: "create" | "edit";
  grantId?: string;
  initialValues?: Partial<ResearchGrantFormValues>;
}) {
  const router = useRouter();
  const initial = {
    title: initialValues?.title ?? "",
    amount: initialValues?.amount ?? "",
    description: initialValues?.description ?? "",
    applyLink: initialValues?.applyLink ?? "",
    infoLink: initialValues?.infoLink ?? "",
    deadline: initialValues?.deadline ?? "",
    deadlineLabel: initialValues?.deadlineLabel ?? "",
    eligibility: initialValues?.eligibility ?? "",
  };

  const draftKey = mode === "edit" ? null : "draft_research_grant_create";
  const [draftFields, updateDraftField, resetDraft] = useFormDraft(
    draftKey,
    initial,
  );
  const queryClient = useQueryClient();

  const { submitting, submit } = useFormSubmit(
    mode !== "edit" ? resetDraft : undefined,
    {
      resetOnSuccess: mode !== "edit",
      successMessage:
        mode === "create"
          ? "Research grant added successfully!"
          : "Research grant updated successfully!",
      errorMessage:
        mode === "create"
          ? "Failed to save research grant."
          : "Failed to update research grant.",
      onSuccess: (response) => {
        if (response.success && response.data) {
          const data = response.data as ResearchGrantWithAuthor;
          upsertToList<ResearchGrantWithAuthor>(
            queryClient,
            ["grants"],
            data,
            mode,
          );
          router.push(`/grants/${data.id}`);
        }
      },
    },
  );

  const isDescriptionOverLimit =
    getRichTextLength(draftFields.description) > MAX_RESEARCH_GRANT_DESCRIPTION;
  const isFormOverLimit = isDescriptionOverLimit;

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (isFormOverLimit) return;

    const formData = new FormData(e.currentTarget);

    await submit(() => {
      if (mode === "edit" && grantId) {
        return updateResearchGrant(formData, grantId);
      }
      return createResearchGrant(formData);
    });
  }

  return (
    <form
      onSubmit={onSubmit}
      className="sb-surface-strong flex flex-col gap-5 p-4 sm:p-6 md:p-10"
    >
      <CautionNote />
      <TextField
        id="grant-title"
        name="title"
        label="Grant Title"
        tip={GRANT_TITLE_TIP}
        placeholder="e.g., Early Career Research Grant 2026"
        required
        maxLength={MAX_RESEARCH_GRANT_TITLE}
        value={draftFields.title}
        onValueChange={(value) => updateDraftField("title", value)}
      />

      <TextField
        id="grant-amount"
        name="amount"
        label="Amount"
        optional
        tip={GRANT_AMOUNT_TIP}
        placeholder="e.g., ₹362,000/month + airfare + ₹200,000 settling-in allowance"
        maxLength={MAX_RESEARCH_GRANT_AMOUNT}
        value={draftFields.amount}
        onValueChange={(value) => updateDraftField("amount", value)}
      />

      <div className="grid gap-5 md:grid-cols-2">
        <div>
          <FieldLabel tip={GRANT_DEADLINE_TIP}>Last Date to Apply</FieldLabel>
          <input
            type="date"
            name="deadline"
            className="sb-input"
            value={draftFields.deadline}
            onChange={(event) =>
              updateDraftField("deadline", event.target.value)
            }
          />
        </div>
        <TextField
          id="grant-deadline-label"
          name="deadlineLabel"
          label="Deadline Note"
          optional
          tip={GRANT_DEADLINE_LABEL_TIP}
          placeholder="e.g., Rolling or Open until filled"
          maxLength={MAX_RESEARCH_GRANT_DEADLINE_LABEL}
          value={draftFields.deadlineLabel}
          onValueChange={(value) => updateDraftField("deadlineLabel", value)}
        />
      </div>

      <TextField
        id="grant-eligibility"
        name="eligibility"
        label="Eligibility"
        optional
        tip={GRANT_ELIGIBILITY_TIP}
        placeholder="e.g., PhD in any discipline, within 5 years of award"
        maxLength={MAX_RESEARCH_GRANT_ELIGIBILITY}
        value={draftFields.eligibility}
        onValueChange={(value) => updateDraftField("eligibility", value)}
      />

      <div className="grid gap-5 md:grid-cols-2">
        <TextField
          id="grant-apply-link"
          name="applyLink"
          type="text"
          label="Apply Link / Email"
          optional
          tip={GRANT_APPLY_LINK_TIP}
          placeholder="https://... or grants@institution.org"
          maxLength={MAX_RESEARCH_GRANT_APPLY_LINK}
          value={draftFields.applyLink}
          onValueChange={(value) => updateDraftField("applyLink", value)}
        />
        <TextField
          id="grant-info-link"
          name="infoLink"
          type="url"
          pattern="https?://.+"
          label="Info Link"
          optional
          tip={GRANT_INFO_LINK_TIP}
          placeholder="https://..."
          maxLength={MAX_RESEARCH_GRANT_INFO_LINK}
          value={draftFields.infoLink}
          onValueChange={(value) => updateDraftField("infoLink", value)}
        />
      </div>

      <div>
        <FieldLabel tip={GRANT_DESCRIPTION_TIP}>How to Apply</FieldLabel>
        <Editor
            maxLength={MAX_RESEARCH_GRANT_DESCRIPTION}
            value={draftFields.description}
            onChange={(data) => updateDraftField("description", data)}
          />
          <input
            type="hidden"
            name="description"
            value={draftFields.description}
          />
          
        </div>

      <div className="mt-2 flex justify-end gap-3">
        <FormCancelButton />
        <SubmitBtnWithAuth className="sb-button-accent" disabled={submitting || isFormOverLimit}>
          {mode === "edit" ? "Save Changes" : "Add Research Grant"}
        </SubmitBtnWithAuth>
      </div>
    </form>
  );
}
