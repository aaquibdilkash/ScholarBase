"use client";

import { useActionState, useEffect, useState } from "react";
import { useFormStatus } from "react-dom";

import { createJournalIssueAction, updateJournalIssueAction, type VenueActionResult } from "@/app/actions/publishing";
import { InfoTooltip } from "@/components/ui/InfoTooltip";
import { Editor } from "@/components/ui/Editor";
import { ContentImageUploadField } from "@/components/upload/ContentImageUploadField";
import { TextField } from "@/components/ui/TextField";
import { useFormDraft, useResetDraftOnSuccess } from "@/hooks/useFormDraft";

const EMPTY: VenueActionResult = { success: false, message: "" };
const STATUSES = ["DRAFT", "OPEN", "LOCKED", "PUBLISHED", "ARCHIVED"] as const;

type IssueDraft = {
  volume: string;
  number: string;
  title: string;
  description: string;
  publicationDate: string;
  doi: string;
  coverImageUrl: string;
};

const EMPTY_ISSUE_DRAFT: IssueDraft = {
  volume: "",
  number: "",
  title: "",
  description: "",
  publicationDate: "",
  doi: "",
  coverImageUrl: "",
};

function Submit({ children }: { children: string }) {
  const { pending } = useFormStatus();
  return <button className="sb-button-primary" disabled={pending} type="submit">{pending ? "Saving…" : children}</button>;
}

export function JournalIssueForm({ venueId }: { venueId: string }) {
  const [state, action] = useActionState(createJournalIssueAction, EMPTY);
  const [draft, updateDraftField, resetDraft] = useFormDraft<IssueDraft>(
    `draft_journal_issue_${venueId}`,
    EMPTY_ISSUE_DRAFT,
  );
  useResetDraftOnSuccess(state, resetDraft);

  return <form action={action} className="mt-4 grid gap-4 sm:grid-cols-2">
    <input type="hidden" name="venueId" value={venueId} />
    <div><label className="sb-label inline-flex items-center gap-1.5" htmlFor={`${venueId}-issue-volume`}>Volume <InfoTooltip message="Annual journal volume. It normally increments once per publication year." /></label><input required id={`${venueId}-issue-volume`} name="volume" type="number" min="1" className="sb-input" placeholder="1" value={draft.volume} onChange={(event) => updateDraftField("volume", event.target.value)} /></div>
    <div><label className="sb-label inline-flex items-center gap-1.5" htmlFor={`${venueId}-issue-number`}>Issue number <InfoTooltip message="The issue number within the volume, for example 1 through 4 for a quarterly journal." /></label><input required id={`${venueId}-issue-number`} name="number" type="number" min="1" className="sb-input" placeholder="1" value={draft.number} onChange={(event) => updateDraftField("number", event.target.value)} /></div>
    <div className="sm:col-span-2"><TextField id={`${venueId}-issue-title`} name="title" label="Issue title" tip="Optional theme or special issue title shown in the archive." maxLength={160} className="sb-input" placeholder="Special issue on…" value={draft.title} onValueChange={(value) => updateDraftField("title", value)} /></div>
    <div className="sm:col-span-2"><label className="sb-label inline-flex items-center gap-1.5" htmlFor={`${venueId}-issue-description`}>Issue description <InfoTooltip message="A short editorial description explaining the issue theme and scope." /></label><Editor value={draft.description} onChange={(value) => updateDraftField("description", value)} maxLength={4000} /><input type="hidden" name="description" value={draft.description} /></div>
    <div><label className="sb-label inline-flex items-center gap-1.5" htmlFor={`${venueId}-issue-publication-date`}>Publication date <InfoTooltip message="The date the issue is formally released to readers." /></label><input id={`${venueId}-issue-publication-date`} name="publicationDate" type="date" className="sb-input" value={draft.publicationDate} onChange={(event) => updateDraftField("publicationDate", event.target.value)} /></div>
    <TextField id={`${venueId}-issue-doi`} name="doi" label="Issue DOI" tip="The DOI for the complete issue, if assigned by a DOI agency." maxLength={256} className="sb-input" placeholder="10.xxxx/…" value={draft.doi} onValueChange={(value) => updateDraftField("doi", value)} />
    <div className="sm:col-span-2"><label className="sb-label inline-flex items-center gap-1.5">Cover image <InfoTooltip message="Optional cover image for the public issue archive." /></label><ContentImageUploadField kind="journal-cover" value={draft.coverImageUrl} onChange={(value) => updateDraftField("coverImageUrl", value)} buttonLabel="Upload cover image" /><input type="hidden" name="coverImageUrl" value={draft.coverImageUrl} /></div>
    <div className="sm:col-span-2 flex flex-wrap items-center gap-3"><Submit>Create issue</Submit>{state.message ? <p role={state.success ? "status" : "alert"} className="text-sm text-slate-600 dark:text-slate-300">{state.message}</p> : null}</div>
  </form>;
}

export function JournalIssueStatusForm({ issueId, status, isPublished, title = null, description = null, publicationDate = null, coverImageUrl = null, doi = null }: { issueId: string; status: string; isPublished: boolean; title?: string | null; description?: string | null; publicationDate?: Date | string | null; coverImageUrl?: string | null; doi?: string | null }) {
  const [state, action] = useActionState(updateJournalIssueAction, EMPTY);
  const [descriptionValue, setDescriptionValue] = useState(description ?? "");
  const [coverValue, setCoverValue] = useState(coverImageUrl ?? "");
  // Keep the hidden input in sync with the promoted URL the action returns;
  // otherwise the next save re-submits a draft path that has already been moved.
  useEffect(() => {
    if (state.success && state.coverImageUrl !== undefined) {
      setCoverValue(state.coverImageUrl ?? "");
    }
  }, [state.success, state.coverImageUrl]);
  const date = publicationDate ? (publicationDate instanceof Date ? publicationDate.toISOString() : publicationDate).slice(0, 10) : "";
  return <form action={action} className="space-y-3"><input type="hidden" name="issueId" value={issueId} /><div className="flex flex-wrap items-center gap-2"><select name="status" defaultValue={status} className="sb-input w-auto py-1.5 text-sm">{STATUSES.map((value) => <option key={value} value={value}>{value}</option>)}</select><label className="inline-flex items-center gap-1.5 text-sm"><input type="checkbox" name="isPublished" value="true" defaultChecked={isPublished} /> Public</label></div><div className="grid gap-3 sm:grid-cols-2"><TextField id={`${issueId}-title`} name="title" label="Issue title" tip="Optional theme or special issue title shown in the archive." maxLength={160} defaultValue={title ?? ""} className="sb-input text-sm" placeholder="Issue title" /><div><label htmlFor={`${issueId}-publication-date`} className="sb-label inline-flex items-center gap-1.5">Publication date <InfoTooltip message="The date the issue is formally released to readers." /></label><input id={`${issueId}-publication-date`} name="publicationDate" type="date" defaultValue={date} className="sb-input" /></div><TextField id={`${issueId}-doi`} name="doi" label="Issue DOI" tip="The DOI for the complete issue, if assigned by a DOI agency." maxLength={256} defaultValue={doi ?? ""} className="sb-input text-sm" placeholder="Issue DOI" /><div className="sm:col-span-2"><ContentImageUploadField kind="journal-cover" value={coverValue} onChange={setCoverValue} buttonLabel="Upload cover image" /><input type="hidden" name="coverImageUrl" value={coverValue} /></div><div className="sm:col-span-2"><label className="sb-label inline-flex items-center gap-1.5">Issue description <InfoTooltip message="A short editorial description explaining the issue theme and scope." /></label><Editor value={descriptionValue} onChange={setDescriptionValue} maxLength={4000} /><input type="hidden" name="description" value={descriptionValue} /></div></div><div className="flex flex-wrap items-center gap-2"><Submit>Save</Submit>{state.message ? <span className="text-xs text-slate-500">{state.message}</span> : null}</div></form>;
}
