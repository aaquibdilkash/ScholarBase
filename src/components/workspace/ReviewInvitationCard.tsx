"use client";

import { useActionState, useState } from "react";
import type { ReviewModel } from "@prisma/client";
import { Check, XCircle } from "lucide-react";

import {
  respondToReviewInvitationAction,
  type ReviewActionResult,
} from "@/app/actions/reviews";
import { ActionResultMessage } from "@/components/workspace/ActionResultMessage";
import { ReviewConflictForm } from "@/components/workspace/ReviewConflictForm";
import { SubmitBtn } from "@/components/ui/SubmitBtn";
import { TextField } from "@/components/ui/TextField";
import { MAX_REVIEW_CONFLICT_REASON } from "@/lib/publishing/constants";
import { REVIEW_MODEL_LABELS } from "@/lib/publishing/labels";

const EMPTY: ReviewActionResult = { success: false, message: "" };

/**
 * Peer-review invitation response gate.
 *
 * Invited reviewers read the title and abstract first and explicitly accept,
 * decline (for availability/fit), or declare a conflict of interest before
 * gaining access to the manuscript PDF and report form.
 */
export function ReviewInvitationCard({
  manuscriptId,
  reviewModel,
}: {
  manuscriptId: string;
  reviewModel: ReviewModel;
}) {
  const [acceptState, acceptAction] = useActionState(
    respondToReviewInvitationAction,
    EMPTY,
  );
  const [declineState, declineAction] = useActionState(
    respondToReviewInvitationAction,
    EMPTY,
  );
  const [declining, setDeclining] = useState(false);
  const [reason, setReason] = useState("");

  return (
    <section aria-labelledby="invitation-heading" className="sb-card space-y-4">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <h2
            id="invitation-heading"
            className="text-base font-semibold text-slate-950 dark:text-slate-50"
          >
            Review invitation
          </h2>
          <span className="rounded-full border border-[var(--card-border)] px-2.5 py-0.5 text-[11px] font-medium text-slate-600 dark:text-slate-300">
            {REVIEW_MODEL_LABELS[reviewModel]}
          </span>
        </div>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Review the title and abstract below. Accepting confirms
          confidentiality and unlocks the manuscript PDF and report form.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <form action={acceptAction}>
          <input name="manuscriptId" type="hidden" value={manuscriptId} />
          <input name="decision" type="hidden" value="ACCEPT" />
          <SubmitBtn
            className="sb-button-primary inline-flex items-center gap-1.5"
            loadingText="Accepting…"
          >
            <Check className="h-4 w-4" aria-hidden="true" />
            Accept to review
          </SubmitBtn>
        </form>

        <button
          type="button"
          onClick={() => setDeclining((open) => !open)}
          className="sb-button-soft inline-flex items-center gap-1.5"
        >
          <XCircle className="h-4 w-4" aria-hidden="true" />
          {declining ? "Cancel decline" : "Decline invitation"}
        </button>
      </div>

      <ActionResultMessage state={acceptState} />

      {declining ? (
        <form
          action={declineAction}
          className="space-y-3 rounded-xl border border-[var(--card-border)] p-3"
        >
          <input name="manuscriptId" type="hidden" value={manuscriptId} />
          <input name="decision" type="hidden" value="DECLINE" />
          <TextField
            as="textarea"
            id="review-decline-reason"
            name="reason"
            label="Reason for declining"
            optional
            tip="Optional note for the editorial desk (for example, outside your area or unavailable this month)."
            maxLength={MAX_REVIEW_CONFLICT_REASON}
            className="mt-1 min-h-20"
            onValueChange={setReason}
            placeholder="Unavailable right now or outside my expertise."
            value={reason}
          />
          <div className="flex flex-wrap items-center gap-3">
            <SubmitBtn className="sb-button-soft" loadingText="Recording…">
              Confirm decline
            </SubmitBtn>
            <ActionResultMessage state={declineState} />
          </div>
        </form>
      ) : null}

      <ReviewConflictForm manuscriptId={manuscriptId} />
    </section>
  );
}
