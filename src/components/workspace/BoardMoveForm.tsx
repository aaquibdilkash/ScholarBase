"use client";

import { useActionState, useEffect, useState } from "react";
import { useFormStatus } from "react-dom";
import { Loader2 } from "lucide-react";

import {
  decideManuscriptAction,
  type ReviewActionResult,
} from "@/app/actions/reviews";

/**
 * One quick triage move on a decision-board card.
 *
 * Requires an explicit two-tap confirmation so a stray touch on mobile never
 * silently changes manuscript status or notifies an author by mistake.
 */
const EMPTY_RESULT: ReviewActionResult = { success: false, message: "" };

function MoveButton({ label }: { label: string }) {
  const { pending } = useFormStatus();

  return (
    <button
      className="inline-flex items-center gap-1 rounded-full border border-blue-600/30 bg-blue-600 px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed"
      disabled={pending}
      type="submit"
    >
      {pending ? (
        <>
          <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
          Moving…
        </>
      ) : (
        label
      )}
    </button>
  );
}

export function BoardMoveForm({
  manuscriptId,
  toStatus,
  label,
}: {
  manuscriptId: string;
  toStatus: string;
  label: string;
}) {
  const [state, formAction] = useActionState(decideManuscriptAction, EMPTY_RESULT);
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    if (state.success) setConfirming(false);
  }, [state]);

  if (!confirming) {
    return (
      <button
        className="inline-flex items-center gap-1 rounded-full border border-[var(--card-border)] px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition hover:border-slate-400 hover:bg-slate-50 dark:text-slate-300 dark:hover:border-slate-500 dark:hover:bg-slate-800"
        onClick={() => setConfirming(true)}
        type="button"
      >
        {label}
      </button>
    );
  }

  return (
    <form action={formAction} className="inline-flex flex-wrap items-center gap-1.5">
      <input type="hidden" name="manuscriptId" value={manuscriptId} />
      <input type="hidden" name="toStatus" value={toStatus} />
      <MoveButton label={`Confirm ${label.toLowerCase()}`} />
      <button
        className="text-[11px] font-medium text-slate-500 underline-offset-2 hover:underline dark:text-slate-400"
        onClick={() => setConfirming(false)}
        type="button"
      >
        Cancel
      </button>
      {!state.success && state.message ? (
        <p className="mt-1 basis-full text-[11px] text-red-600 dark:text-red-400" role="alert">
          {state.message}
        </p>
      ) : null}
    </form>
  );
}
