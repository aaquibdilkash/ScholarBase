"use client";

import { useActionState, useState } from "react";

import {
  declareReviewConflictAction,
  type ReviewActionResult,
} from "@/app/actions/reviews";
import { ActionResultMessage } from "@/components/workspace/ActionResultMessage";
import { TextField } from "@/components/ui/TextField";
import { SubmitBtn } from "@/components/ui/SubmitBtn";
import { MAX_REVIEW_CONFLICT_REASON } from "@/lib/publishing/constants";

const EMPTY: ReviewActionResult = { success: false, message: "" };

export function ReviewConflictForm({ manuscriptId }: { manuscriptId: string }) {
  const [state, formAction] = useActionState(declareReviewConflictAction, EMPTY);
  const [reason, setReason] = useState("");

  return (
    <form action={formAction} className="mt-4 rounded-xl border border-amber-300/60 bg-amber-50/70 p-3 dark:border-amber-500/30 dark:bg-amber-950/20">
      <input name="manuscriptId" type="hidden" value={manuscriptId} />
      <TextField
        as="textarea"
        id="review-conflict-reason"
        name="reason"
        label="Cannot review this paper?"
        tip="Declare any personal, professional, financial, or other conflict. This permanently recuses you from the current manuscript and alerts the editorial desk."
        maxLength={MAX_REVIEW_CONFLICT_REASON}
        className="mt-1 min-h-20"
        onValueChange={setReason}
        placeholder="Explain the conflict for the editor."
        required
        value={reason}
      />
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <SubmitBtn className="sb-button-soft" loadingText="Recording…">
          Declare conflict and recuse
        </SubmitBtn>
        <ActionResultMessage state={state} />
      </div>
    </form>
  );
}
