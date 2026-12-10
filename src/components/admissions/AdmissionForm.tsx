"use client";

import {
  updateAdmission,
  createAdmission,
} from "@/app/actions/admissions";
import { SubmitBtnWithAuth } from "@/components/ui/SubmitBtnWithAuth";
import { Select } from "@/components/ui/Select";
import { useFormDraft } from "@/hooks/useFormDraft";
import { useFormSubmit } from "@/hooks/useFormSubmit";
import { Editor } from "@/components/ui/Editor";
import { ContentImageUploadField } from "@/components/upload/ContentImageUploadField";
import { FormCancelButton } from "@/components/ui/FormCancelButton";
import { useQueryClient } from "@tanstack/react-query";
import { upsertToList } from "@/utils/cacheMutation";
import { useRouter } from "next/navigation";
import { CautionNote } from "@/components/ui/CautionNote";
import { getTodayString } from "@/lib/date";
import {
  MAX_ADMISSION_UNIVERSITY,
  MAX_ADMISSION_DEPARTMENT,
  MAX_ADMISSION_LOCATION,
  MAX_ADMISSION_DESCRIPTION,
  MAX_ADMISSION_NOTIFICATION_LINK,
  MAX_ADMISSION_APPLY_LINK,
} from "@/lib/constants";
import { getRichTextLength } from "@/lib/html";
import type { AdmissionWithAuthor } from "@/types/cards";
import { ADMISSION_LEVELS } from "@/lib/admissions";
import { InfoTooltip } from "@/components/ui/InfoTooltip";
import { FieldLabel } from "@/components/ui/FieldLabel";
import { TextField } from "@/components/ui/TextField";
import {
  ADMISSION_UNIVERSITY_TIP,
  ADMISSION_DEPARTMENT_TIP,
  ADMISSION_LOCATION_TIP,
  ADMISSION_LEVEL_TIP,
  ADMISSION_DEADLINE_TIP,
  ADMISSION_DESCRIPTION_TIP,
  ADMISSION_NOTIFICATION_LINK_TIP,
  ADMISSION_APPLY_LINK_TIP,
} from "@/constants/tooltips";

export type AdmissionFormValues = {
  university: string;
  department: string;
  location: string;
  level: string;
  deadline: string;
  isRolling: boolean;
  description: string;
  notificationLink: string;
  applyLink: string;
  imageUrl: string;
};

export default function AdmissionForm({
  mode,
  admissionId,
  initialValues,
}: {
  mode: "create" | "edit";
  admissionId?: string;
  initialValues?: Partial<AdmissionFormValues>;
}) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const initial = {
    university: initialValues?.university ?? "",
    department: initialValues?.department ?? "",
    location: initialValues?.location ?? "",
    level: initialValues?.level ?? "PHD",
    deadline: initialValues?.deadline ?? "",
    isRolling: initialValues?.isRolling ?? false,
    description: initialValues?.description ?? "",
    notificationLink: initialValues?.notificationLink ?? "",
    applyLink: initialValues?.applyLink ?? "",
    imageUrl: initialValues?.imageUrl ?? "",
  };

  const draftKey = mode === "edit" ? null : "draft_admission_create";
  const [draftFields, updateDraftField, resetDraft] = useFormDraft(
    draftKey,
    initial,
  );

  const today = getTodayString();

  const { submitting, submit } = useFormSubmit(mode !== "edit" ? resetDraft : undefined, {
    resetOnSuccess: mode !== "edit",
    successMessage:
      mode === "edit"
        ? "Admission updated successfully!"
        : "Admission posted successfully!",
    errorMessage:
      mode === "edit"
        ? "Failed to update admission."
        : "Failed to post admission.",
    onSuccess: (response) => {
      if (!response.success) return;
      const data = response.data as AdmissionWithAuthor;
      upsertToList<AdmissionWithAuthor>(
        queryClient,
        ["admissions"],
        data,
        mode,
      );
      router.push(`/admissions/${data.id}`);
    }
  });

  const isDescriptionOverLimit =
    getRichTextLength(draftFields.description) > MAX_ADMISSION_DESCRIPTION;
  const isFormOverLimit = isDescriptionOverLimit;

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (isFormOverLimit) return;

    const formData = new FormData(e.currentTarget);

    await submit(() => {
      if (mode === "edit" && admissionId) {
        return updateAdmission(formData, admissionId);
      } else {
        return createAdmission(formData);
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
        id="admission-university"
        name="university"
        label="University / Institute"
        tip={ADMISSION_UNIVERSITY_TIP}
        placeholder="e.g., Jamia Millia Islamia"
        required
        maxLength={MAX_ADMISSION_UNIVERSITY}
        value={draftFields.university}
        onValueChange={(value) => updateDraftField("university", value)}
      />

      <TextField
        id="admission-department"
        name="department"
        label="Department / Faculty"
        optional
        tip={ADMISSION_DEPARTMENT_TIP}
        placeholder="e.g., Department of Management Studies or multiple departments"
        maxLength={MAX_ADMISSION_DEPARTMENT}
        value={draftFields.department}
        onValueChange={(value) => updateDraftField("department", value)}
      />

      <TextField
        id="admission-location"
        name="location"
        label="Location of Institution"
        optional
        tip={ADMISSION_LOCATION_TIP}
        placeholder="e.g., New Delhi, India"
        maxLength={MAX_ADMISSION_LOCATION}
        value={draftFields.location}
        onValueChange={(value) => updateDraftField("location", value)}
      />


      <div>
        <FieldLabel tip={ADMISSION_LEVEL_TIP}>Degree Level</FieldLabel>
        <Select
          name="level"
          className="sb-input"
          value={draftFields.level}
          onChange={(e) => updateDraftField("level", e.target.value)}
        >
          {ADMISSION_LEVELS.map((level) => (
            <option key={level.value} value={level.value}>
              {level.label}
            </option>
          ))}
        </Select>
      </div>

      <div>
        <FieldLabel htmlFor="admission-deadline" tip={ADMISSION_DEADLINE_TIP}>
          Last Date to Apply
        </FieldLabel>
        <input
          id="admission-deadline"
          type="date"
          name="deadline"
          className="sb-input"
          required={!draftFields.isRolling}
          min={today}
          value={draftFields.deadline}
          onChange={(e) => updateDraftField("deadline", e.target.value)}
          disabled={submitting || draftFields.isRolling}
        />
      </div>

      <label className="inline-flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
        <input
          type="checkbox"
          name="isRolling"
          className="h-4 w-4 rounded border-slate-300"
          checked={draftFields.isRolling}
          onChange={(e) => {
            updateDraftField("isRolling", e.target.checked);
            if (e.target.checked) updateDraftField("deadline", "");
          }}
          disabled={submitting}
        />
        Rolling applications (no fixed closing date)
        <InfoTooltip message="Use this when applications are reviewed continuously and the institution has not published a fixed closing date." />
      </label>

      <div>
        <FieldLabel optional tip="Main image shown on the admission list card and detail page header.">
          Cover Image
        </FieldLabel>
        <ContentImageUploadField
          kind="admission-cover"
          value={draftFields.imageUrl}
          onChange={(url) => updateDraftField("imageUrl", url)}
        />
        <input type="hidden" name="coverImageUrl" value={draftFields.imageUrl} />
      </div>

      <div>
        <FieldLabel tip={ADMISSION_DESCRIPTION_TIP}>
          Seat Matrix / Eligibility Notes
        </FieldLabel>
        <Editor
          value={draftFields.description}
          onChange={(data) => updateDraftField("description", data)}
          maxLength={MAX_ADMISSION_DESCRIPTION}
        />
        <input
          type="hidden"
          name="description"
          value={draftFields.description}
        />
      </div>

      <TextField
        id="admission-notification-link"
        name="notificationLink"
        label="Notification Circular URL"
        tip={ADMISSION_NOTIFICATION_LINK_TIP}
        type="url"
        pattern="https?://.+"
        placeholder="https://university.edu/admission-notice.pdf"
        required
        maxLength={MAX_ADMISSION_NOTIFICATION_LINK}
        value={draftFields.notificationLink}
        onValueChange={(value) => updateDraftField("notificationLink", value)}
      />

      <TextField
        id="admission-apply-link"
        name="applyLink"
        label="Application Portal URL / Email"
        tip={ADMISSION_APPLY_LINK_TIP}
        type="text"
        placeholder="https://jmicoe.in or admissions@university.edu"
        required
        maxLength={MAX_ADMISSION_APPLY_LINK}
        value={draftFields.applyLink}
        onValueChange={(value) => updateDraftField("applyLink", value)}
      />

      <div className="mt-2 flex justify-end gap-3">
        <FormCancelButton />
        <SubmitBtnWithAuth
          className="sb-button-accent"
          disabled={submitting || isFormOverLimit}
          loadingText={mode === "edit" ? "Saving..." : "Posting..."}
        >
          {mode === "edit" ? "Save Changes" : "Post Notification"}
        </SubmitBtnWithAuth>
      </div>
    </form>
  );
}
