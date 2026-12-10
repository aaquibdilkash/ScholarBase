"use client";

import { useRouter } from "next/navigation";
import {
  createResearchTool,
  updateResearchTool,
} from "@/app/actions/researchTools";
import { SubmitBtnWithAuth } from "@/components/ui/SubmitBtnWithAuth";
import { useFormDraft } from "@/hooks/useFormDraft";
import { useFormSubmit } from "@/hooks/useFormSubmit";
import { Editor } from "@/components/ui/Editor";
import { FormCancelButton } from "@/components/ui/FormCancelButton";
import { useQueryClient } from "@tanstack/react-query";
import { upsertToList } from "@/utils/cacheMutation";
import { CautionNote } from "@/components/ui/CautionNote";
import {
  MAX_RESEARCH_TOOL_NAME,
  MAX_RESEARCH_TOOL_WEBSITE,
  MAX_RESEARCH_TOOL_DESCRIPTION,
  MAX_RESEARCH_TOOL_USE,
} from "@/lib/constants";
import { getRichTextLength } from "@/lib/html";
import type { ResearchToolWithAuthor } from "@/types/cards";
import { FieldLabel } from "@/components/ui/FieldLabel";
import { TextField } from "@/components/ui/TextField";
import {
  RESEARCH_TOOL_NAME_TIP,
  RESEARCH_TOOL_WEBSITE_TIP,
  RESEARCH_TOOL_USE_TIP,
  RESEARCH_TOOL_DESCRIPTION_TIP,
} from "@/constants/tooltips";

export type ResearchToolFormValues = {
  name: string;
  website: string;
  use: string;
  description: string;
};

export default function ResearchToolForm({
  mode,
  toolId,
  initialValues,
}: {
  mode: "create" | "edit";
  toolId?: string;
  initialValues?: Partial<ResearchToolFormValues>;
}) {
  const router = useRouter();
  const initial = {
    name: initialValues?.name ?? "",
    website: initialValues?.website ?? "",
    use: initialValues?.use ?? "",
    description: initialValues?.description ?? "",
  };

  const draftKey = mode === "edit" ? null : "draft_researchtool_create";
  const [draftFields, updateDraftField, resetDraft] = useFormDraft(
    draftKey,
    initial
  );
  const queryClient = useQueryClient();

  const { submitting, submit } = useFormSubmit(
    mode !== "edit" ? resetDraft : undefined,
    {
      resetOnSuccess: mode !== "edit",
      successMessage:
        mode === "create"
          ? "Research tool added successfully!"
          : "Research tool updated successfully!",
      errorMessage:
        mode === "create"
          ? "Failed to add research tool."
          : "Failed to update research tool.",
      onSuccess: (response) => {
        if (response.success && response.data) {
          const data = response.data as ResearchToolWithAuthor;
          upsertToList<ResearchToolWithAuthor>(
            queryClient,
            ["researchTools"],
            data,
            mode,
          );
          router.push(`/research-tools/${data.id}`);
        }
      },
    },
  );

  const isDescriptionOverLimit =
    getRichTextLength(draftFields.description) > MAX_RESEARCH_TOOL_DESCRIPTION;
  const isFormOverLimit = isDescriptionOverLimit;

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (isFormOverLimit) return;

    const formData = new FormData(e.currentTarget);

    await submit(() => {
      if (mode === "edit" && toolId) {
        return updateResearchTool(formData, toolId);
      } else {
        return createResearchTool(formData);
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
        id="research-tool-name"
        name="name"
        label="Tool Name"
        tip={RESEARCH_TOOL_NAME_TIP}
        placeholder="e.g., Zotero"
        required
        maxLength={MAX_RESEARCH_TOOL_NAME}
        value={draftFields.name}
        onValueChange={(value) => updateDraftField("name", value)}
      />

      <TextField
        id="research-tool-website"
        name="website"
        type="url"
        pattern="https?://.+"
        label="Website"
        tip={RESEARCH_TOOL_WEBSITE_TIP}
        placeholder="e.g., https://www.zotero.org/"
        required
        maxLength={MAX_RESEARCH_TOOL_WEBSITE}
        value={draftFields.website}
        onValueChange={(value) => updateDraftField("website", value)}
      />

      <TextField
        id="research-tool-use"
        name="use"
        label="Primary Use"
        tip={RESEARCH_TOOL_USE_TIP}
        placeholder="e.g., Reference Management"
        required
        maxLength={MAX_RESEARCH_TOOL_USE}
        value={draftFields.use}
        onValueChange={(value) => updateDraftField("use", value)}
      />

      <div>
        <FieldLabel tip={RESEARCH_TOOL_DESCRIPTION_TIP}>
          Description
        </FieldLabel>
        <Editor
          value={draftFields.description}
          onChange={(data) => updateDraftField("description", data)}
          maxLength={MAX_RESEARCH_TOOL_DESCRIPTION}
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
          {mode === "edit" ? "Save Changes" : "Add Research Tool"}
        </SubmitBtnWithAuth>
      </div>
    </form>
  );
}
