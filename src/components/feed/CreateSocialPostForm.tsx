"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState, useEffect } from "react";
import { createSocialPost } from "@/app/actions/feed";
import { useToast } from "@/components/ui/Toast";
import { actionErrorMessage, friendlyActionError } from "@/lib/utils";
import { ImageUploadField } from "@/components/upload/ImageUploadField";
import { SubmitBtnWithAuth } from "@/components/ui/SubmitBtnWithAuth";
import { useFormDraft } from "@/hooks/useFormDraft";
import { FeedPostEditor } from "@/components/feed/FeedPostEditor";
import type { SocialPostWithAuthor } from "@/types/cards";
import { type MentionUser } from "@/components/interactions/MentionComposer";
import { FEED_IMAGE_TIP } from "@/constants/tooltips";
import { MAX_SOCIAL_POST_CONTENT } from "@/lib/constants";
import { useIsFrozen } from "@/components/interactions/FrozenUserProvider";
import { getRichTextLength } from "@/lib/html";

export function CreateSocialPostForm() {
  const formRef = useRef<HTMLFormElement>(null);
  const { toast } = useToast();
  const queryClient = useQueryClient();
  // Frozen accounts are blocked from posting — proactively hide the composer
  // instead of letting the user hit a rejected server action.
  const isFrozen = useIsFrozen();
  const [imageUrl, setImageUrl] = useState<string>("");
  const [imageBusy, setImageBusy] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [mentionedUsers, setMentionedUsers] = useState<MentionUser[]>([]);

  const [draftFields, updateDraftField, resetDraft, isRestored] = useFormDraft(
    "draft_social_post",
    { content: "", imageUrl: "" },
  );

  // Restore image URL from the draft once hydration completes. The "have I
  // already restored?" flag is a REF (not a value comparison like
  // `draftFields.imageUrl && !imageUrl`) because a value comparison cannot tell
  // "not restored yet" apart from "the user just removed the image" — both have
  // an empty local state while the draft still holds a URL. That ambiguity made
  // removals silently skip persistence and the image reappeared on refresh.
  const restoredImageRef = useRef<string | null>(null);

  useEffect(() => {
    if (!isRestored) return;

    // First pass after hydration: adopt the draft value, never overwrite it.
    if (restoredImageRef.current === null) {
      const saved = draftFields.imageUrl ?? "";
      restoredImageRef.current = saved;
      if (saved) setImageUrl(saved);
      return;
    }

    // Afterwards local state is the source of truth — including "" on removal,
    // which MUST be written to the draft so it survives a refresh.
    if (draftFields.imageUrl === imageUrl) return;
    updateDraftField("imageUrl", imageUrl);
  }, [isRestored, draftFields.imageUrl, imageUrl, updateDraftField]);

  const draftMentionsKey = "draft_social_post_mentions";
  useEffect(() => {
    if (!isRestored) return;
    try {
      const saved = localStorage.getItem(draftMentionsKey);
      if (!saved) return;
      const parsed: unknown = JSON.parse(saved);
      if (Array.isArray(parsed)) setMentionedUsers(parsed as MentionUser[]);
    } catch {
      // Ignore malformed draft mentions; the content draft remains usable.
    }
  }, [isRestored]);

  useEffect(() => {
    if (!isRestored) return;
    try {
      localStorage.setItem(draftMentionsKey, JSON.stringify(mentionedUsers));
    } catch {
      // The post content and image draft can still be saved if storage is full.
    }
  }, [isRestored, mentionedUsers]);

  const handleSubmit = async (formData: FormData) => {
    if (isFrozen) {
      toast("Your account is frozen. Posting is disabled.", "error");
      return;
    }
    const contentLength = getRichTextLength(draftFields.content);
    if (contentLength === 0) {
      toast("Post content cannot be empty.", "error");
      return;
    }
    if (contentLength > MAX_SOCIAL_POST_CONTENT) {
      toast(`Post content cannot exceed ${MAX_SOCIAL_POST_CONTENT} characters.`, "error");
      return;
    }
    if (imageBusy) {
      toast("Please wait for images to finish uploading.", "error");
      return;
    }
    if (imageUrl) formData.append("imageUrl", imageUrl);
    setSubmitting(true);
    try {
      const response = await createSocialPost(formData);
      if (!response?.success || !response.data) {
        // Backend may have rejected the action (e.g. frozen account or rate
        // limit) — surface the exact reason instead of a generic fallback.
        toast(actionErrorMessage(response, "Failed to create post."), "error");
        return;
      }
      queryClient.setQueriesData<SocialPostWithAuthor[]>(
        { queryKey: ["feed"] },
        (oldData = []) => [response.data, ...oldData],
      );
      resetDraft();
      setImageUrl("");
      setMentionedUsers([]);
      localStorage.removeItem(draftMentionsKey);
      formRef.current?.reset();
      toast("Post published successfully!", "success");
    } catch (error) {
      toast(friendlyActionError(error, "Failed to create post."), "error");
    } finally {
      setSubmitting(false);
    }
  };


  return (
    <div className="sb-surface-strong mb-10 p-6 md:p-7">
      {isFrozen ? (
        <p
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-700 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-400"
        >
          <span aria-hidden>❄</span>
          Your account is frozen. Posting is disabled until a moderator reviews
          your account.
        </p>
      ) : (
      <form ref={formRef} action={handleSubmit} className="flex flex-col gap-4">
        <input type="hidden" name="content" value={draftFields.content} />
        <FeedPostEditor
          value={draftFields.content}
          onChange={(val) => updateDraftField("content", val)}
          mentionedUsers={mentionedUsers}
          onMentionedUsersChange={setMentionedUsers}
        />


        <ImageUploadField
          kind="social"
          value={imageUrl}
          onChange={setImageUrl}
          onUploadingChange={setImageBusy}
          buttonLabel="Add Image"
          tooltip={FEED_IMAGE_TIP}
          hint="Large images are auto-compressed under 500 KB."
          className="w-fit"
        />

        <div className="flex items-center justify-between border-t border-slate-100 pt-4">
          <SubmitBtnWithAuth
            className="sb-button-accent"
            loadingText={imageBusy ? "Uploading..." : undefined}
            disabled={imageBusy || submitting}
          >
            Post Update
          </SubmitBtnWithAuth>
        </div>
      </form>
      )}
    </div>
  );
}
