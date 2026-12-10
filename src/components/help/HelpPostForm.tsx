"use client";
import { useState } from "react";
import { Select } from "@/components/ui/Select";

import { createHelpPost, updateHelpPost } from "@/app/actions/help";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { SubmitBtnWithAuth } from "@/components/ui/SubmitBtnWithAuth";
import { useFormDraft } from "@/hooks/useFormDraft";
import { Editor } from "@/components/ui/Editor";
import { FormCancelButton } from "@/components/ui/FormCancelButton";
import { useToast } from "@/components/ui/Toast";
import { CautionNote } from "@/components/ui/CautionNote";
import { ContentImageUploadField } from "@/components/upload/ContentImageUploadField";
import {
  MAX_HELP_POST_TITLE,
  MAX_HELP_POST_SUBJECT,
  MAX_HELP_POST_MESSAGE,
} from "@/lib/constants";
import { getRichTextLength } from "@/lib/html";
import { actionErrorMessage } from "@/lib/utils";
import type { HelpPostWithAuthor } from "@/types/cards";
import { upsertToList } from "@/utils/cacheMutation";
import { FieldLabel } from "@/components/ui/FieldLabel";
import { TextField } from "@/components/ui/TextField";
import {
  HELP_TITLE_TIP,
  HELP_CATEGORY_TIP,
  HELP_SUBJECT_TIP,
  HELP_MESSAGE_TIP,
  HELP_IMAGE_TIP,
} from "@/constants/tooltips";

export type HelpPostFormValues = {
  title: string;
  category: string;
  subject: string;
  message: string;
  imageUrl: string;
};

export default function HelpPostForm({
  mode,
  helpPostId,
  initialValues,
}: {
  mode: "create" | "edit";
  helpPostId?: string;
  initialValues?: Partial<HelpPostFormValues>;
}) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const { toast } = useToast();
  const initial = {
    title: initialValues?.title ?? "",
    category: initialValues?.category ?? "",
    subject: initialValues?.subject ?? "",
    message: initialValues?.message ?? "",
    imageUrl: initialValues?.imageUrl ?? "",
  };

  const draftKey = mode === "edit" ? null : "draft_helppost_create";
  const [draftFields, updateDraftField, resetDraft] = useFormDraft(
    draftKey,
    initial,
  );
  const [imageBusy, setImageBusy] = useState(false);

  const createMutation = useMutation({
    mutationFn: createHelpPost,
    onSuccess: (response) => {
      if (!response.success || !response.data) {
        toast(actionErrorMessage(response, "Failed to create help post."), "error");
        return;
      }
      const newPost = response.data as HelpPostWithAuthor;
      upsertToList<HelpPostWithAuthor>(queryClient, ["helpPosts"], newPost, "create");
      resetDraft();
      toast("Help post created successfully!", "success");
      router.push(`/help/${newPost.id}`);
    },
    onError: (error) => {
      toast(error.message, "error");
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ formData, id }: { formData: FormData; id: string }) =>
      updateHelpPost(formData, id),
    onSuccess: (response) => {
      if (!response.success || !response.data) {
        toast(actionErrorMessage(response, "Failed to update help post."), "error");
        return;
      }
      const updatedPost = response.data as HelpPostWithAuthor;
      upsertToList<HelpPostWithAuthor>(queryClient, ["helpPosts"], updatedPost, "edit");
      queryClient.setQueryData(["helpPost", updatedPost.id], updatedPost);
      toast("Help post updated successfully!", "success");
      router.push(`/help/${updatedPost.id}`);
    },
    onError: (error) => {
      toast(error.message, "error");
    },
  });

  const isMessageOverLimit =
    getRichTextLength(draftFields.message) > MAX_HELP_POST_MESSAGE;
  const isFormOverLimit = isMessageOverLimit;

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (isFormOverLimit) return;

    const formData = new FormData(e.currentTarget);

    if (mode === "edit" && helpPostId) {
      updateMutation.mutate({ formData, id: helpPostId });
    } else {
      createMutation.mutate(formData);
    }
  }

  const isPending = createMutation.isPending || updateMutation.isPending;

  return (
    <form onSubmit={onSubmit} className="sb-surface-strong p-8 md:p-10">
      <CautionNote />
      <div className="flex flex-col gap-6">
         <TextField
           id="help-title"
           name="title"
           label="Title"
           tip={HELP_TITLE_TIP}
           type="text"
           placeholder="Enter a descriptive title"
           required
           maxLength={MAX_HELP_POST_TITLE}
           value={draftFields.title}
           onValueChange={(value) => updateDraftField("title", value)}
         />

         <div>
           <FieldLabel htmlFor="help-category" tip={HELP_CATEGORY_TIP}>
             Category
           </FieldLabel>
          <Select
            name="category"
            className="sb-select"
            required
            value={draftFields.category}
            onChange={(e) => updateDraftField("category", e.target.value)}
          >
            <option value="">Select a category</option>
            <option value="Bug">Bug Report</option>
            <option value="feature">Feature Request</option>
            <option value="improvement">Site Improvement</option>
            <option value="other">Other</option>
          </Select>
        </div>

         <TextField
           id="help-subject"
           name="subject"
           label="Subject"
           tip={HELP_SUBJECT_TIP}
           placeholder="Short summary of your requirement..."
           required
           maxLength={MAX_HELP_POST_SUBJECT}
           value={draftFields.subject}
           onValueChange={(value) => updateDraftField("subject", value)}
         />

         <div>
           <FieldLabel optional tip={HELP_IMAGE_TIP}>
             Image
           </FieldLabel>
           <ContentImageUploadField
             kind="help-cover"
             value={draftFields.imageUrl}
             onChange={(url) => updateDraftField("imageUrl", url)}
             onUploadingChange={setImageBusy}
             buttonLabel="Add Image"
             tooltip={HELP_IMAGE_TIP}
           />
           <input
             type="hidden"
             name="coverImageUrl"
             value={draftFields.imageUrl}
           />
         </div>

         <div>
           <FieldLabel tip={HELP_MESSAGE_TIP}>Message</FieldLabel>
           <Editor
             value={draftFields.message}
             onChange={(data) => updateDraftField("message", data)}
             maxLength={MAX_HELP_POST_MESSAGE}
           />
           <input type="hidden" name="message" value={draftFields.message} />
         </div>

        <div className="pt-4 border-t border-slate-100 flex justify-end gap-3">
          <FormCancelButton />
          <SubmitBtnWithAuth
            disabled={isPending || isFormOverLimit || imageBusy}
            loadingText={mode === "edit" ? "Saving..." : "Posting..."}
            className={
              mode === "edit" ? "sb-button-accent" : "sb-button-primary"
            }
          >
            {isPending
              ? mode === "edit"
                ? "Saving..."
                : "Posting..."
              : mode === "edit"
              ? "Save"
              : "Post"}
          </SubmitBtnWithAuth>
        </div>
      </div>
    </form>
  );
}
