"use client";

import { useActionState, useEffect, useState } from "react";

import {
  addEditorialNoteAction,
  type ReviewActionResult,
} from "@/app/actions/reviews";
import { ActionResultMessage } from "@/components/workspace/ActionResultMessage";
import { LocalDate } from "@/components/ui/LocalDate";
import { SubmitBtn } from "@/components/ui/SubmitBtn";
import { TextField } from "@/components/ui/TextField";

export type EditorialNoteItem = {
  id: string;
  note: string | null;
  createdAt: Date;
  authorName: string | null;
};

const EMPTY: ReviewActionResult = { success: false, message: "" };
const MAX_EDITORIAL_NOTE = 2000;

/**
 * Private internal discussion log visible only to venue editors and admins.
 * Never exposed to authors or external reviewers.
 */
export function EditorialNotesPanel({
  manuscriptId,
  notes,
}: {
  manuscriptId: string;
  notes: EditorialNoteItem[];
}) {
  const [state, formAction] = useActionState(addEditorialNoteAction, EMPTY);
  const [body, setBody] = useState("");

  useEffect(() => {
    if (state.success) setBody("");
  }, [state]);

  return (
    <section aria-labelledby="editorial-notes-heading" className="sb-card">
      <h2
        id="editorial-notes-heading"
        className="text-base font-semibold text-slate-950 dark:text-slate-50"
      >
        Internal editorial notes
      </h2>
      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
        Private to this venue&apos;s editorial desk. Authors and reviewers never see these notes.
      </p>

      {notes.length > 0 ? (
        <ul className="mt-3 space-y-2">
          {notes.map((entry) => (
            <li
              key={entry.id}
              className="rounded-xl border border-[var(--card-border)] bg-slate-50/60 p-3 text-sm dark:bg-slate-900/40"
            >
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {entry.authorName ?? "Editor"} · <LocalDate date={entry.createdAt} />
              </p>
              {entry.note ? (
                <p className="mt-1 whitespace-pre-line text-slate-700 dark:text-slate-200">
                  {entry.note}
                </p>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}

      <form action={formAction} className="mt-4 space-y-3">
        <input type="hidden" name="manuscriptId" value={manuscriptId} />
        <TextField
          as="textarea"
          id="editorial-note-body"
          name="note"
          label="Add desk note"
          maxLength={MAX_EDITORIAL_NOTE}
          className="mt-1 min-h-20"
          onValueChange={setBody}
          placeholder="Record screening observations, reviewer balance notes, or production instructions…"
          required
          value={body}
        />
        <SubmitBtn className="sb-button-soft text-sm" loadingText="Saving…">
          Save internal note
        </SubmitBtn>
        <ActionResultMessage state={state} />
      </form>
    </section>
  );
}
