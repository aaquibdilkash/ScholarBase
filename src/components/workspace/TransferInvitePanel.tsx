"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { Loader2 } from "lucide-react";

import { Select } from "@/components/ui/Select";
import { ActionResultMessage } from "@/components/workspace/ActionResultMessage";
import {
  inviteAuthorToJournalAction,
  type ManuscriptActionResult,
} from "@/app/actions/manuscripts";

export type TransferInvitation = {
  id: string;
  venueId: string;
  journalName: string;
  invitedOn: string;
  /** True when the author declined this invitation; the journal can be retried. */
  declined: boolean;
};

export type TransferCandidate = {
  id: string;
  title: string;
  authorName: string | null;
  authorEmail: string;
  conferenceName: string;
  invitations: TransferInvitation[];
  /** Journals this paper already has a live extended submission with. */
  transferredVenueIds: string[];
};

export type JournalOption = {
  id: string;
  name: string;
};

const EMPTY_RESULT: ManuscriptActionResult = { success: false, message: "" };

function SubmitButton() {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      disabled={pending}
      className="sb-button-primary w-full justify-center sm:w-auto"
    >
      {pending ? (
        <span className="inline-flex items-center gap-2">
          <Loader2 className="h-4 w-4 animate-spin" />
          Sending…
        </span>
      ) : (
        "Send invitation"
      )}
    </button>
  );
}

function InviteForm({
  candidate,
  journals,
  blockedVenueIds = [],
}: {
  candidate: TransferCandidate;
  journals: JournalOption[];
  blockedVenueIds?: readonly string[];
}) {
  const [state, formAction] = useActionState(
    inviteAuthorToJournalAction,
    EMPTY_RESULT,
  );

  const blockedSet = new Set(blockedVenueIds);
  const invitedVenueIds = new Set(
    candidate.invitations
      .filter((invitation) => !invitation.declined)
      .map((invitation) => invitation.venueId),
  );
  const uninvited = journals.filter(
    (journal) =>
      !invitedVenueIds.has(journal.id) &&
      !candidate.transferredVenueIds.includes(journal.id),
  );
  const available = uninvited.filter((journal) => !blockedSet.has(journal.id));
  const blockedJournals = uninvited.filter((journal) => blockedSet.has(journal.id));

  return (
    <article className="sb-card">
      <p className="font-medium">{candidate.title}</p>
      <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
        {candidate.authorName ?? candidate.authorEmail}
        {` · ${candidate.conferenceName}`}
      </p>

      {candidate.invitations.length > 0 && (
        <ul className="mt-3 space-y-1 text-sm text-slate-600 dark:text-slate-300">
          {candidate.invitations.map((invitation) => (
            <li key={invitation.id}>
              {invitation.declined ? "Declined invitation to " : "Invited to "}
              {invitation.journalName}
              {` · ${invitation.invitedOn}`}
            </li>
          ))}
        </ul>
      )}

      {available.length === 0 ? (
        <p className="mt-4 text-sm text-slate-600 dark:text-slate-300">
          {journals.length === 0
            ? "No published journal is accepting extended versions yet."
            : blockedJournals.length > 0
              ? `You hold an editorial seat at ${blockedJournals.map((journal) => journal.name).join(", ")}; another editor at the target journal must initiate that transfer.`
              : "This paper already has an open invitation or a submission at every available journal."}
        </p>
      ) : (
        <form action={formAction} className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
          <input type="hidden" name="manuscriptId" value={candidate.id} />
          <div className="min-w-0 flex-1">
            <label
              htmlFor={`target-${candidate.id}`}
              className="sb-label"
            >
              Invite to
            </label>
            <Select
              id={`target-${candidate.id}`}
              name="targetVenueId"
              className="sb-select"
              defaultValue={available[0]?.id}
            >
              {available.map((journal) => (
                <option key={journal.id} value={journal.id}>
                  {journal.name}
                </option>
              ))}
            </Select>
          </div>
          <SubmitButton />
        </form>
      )}
      {available.length > 0 && blockedJournals.length > 0 ? (
        <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
          Omitted because you hold an editorial role there (another editor must invite):{" "}
          {blockedJournals.map((journal) => journal.name).join(", ")}.
        </p>
      ) : null}

      <div className="mt-3 empty:hidden">
        <ActionResultMessage state={state} />
      </div>
    </article>
  );
}

/**
 * Conference → journal transfer invitations.
 *
 * The editor only invites. The author creates the journal submission, so the
 * list deliberately has no "move" or "accept" control here.
 */
export function TransferInvitePanel({
  candidates,
  journals,
  blockedVenueIds = [],
}: {
  candidates: TransferCandidate[];
  journals: JournalOption[];
  blockedVenueIds?: readonly string[];
}) {
  if (candidates.length === 0) {
    return (
      <p className="sb-card text-sm text-slate-600 dark:text-slate-300">
        No paper is currently accepted to your conference proceedings.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      {candidates.map((candidate) => (
        <InviteForm
          key={candidate.id}
          candidate={candidate}
          journals={journals}
          blockedVenueIds={blockedVenueIds}
        />
      ))}
    </div>
  );
}
