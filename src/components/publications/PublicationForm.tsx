"use client";
import { Select } from "@/components/ui/Select";

import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  createPublication,
  updatePublication,
} from "@/app/actions/publications";
import { SubmitBtnWithAuth } from "@/components/ui/SubmitBtnWithAuth";
import { useFormDraft } from "@/hooks/useFormDraft";
import { useFormSubmit } from "@/hooks/useFormSubmit";
import { Editor } from "@/components/ui/Editor";
import { FormCancelButton } from "@/components/ui/FormCancelButton";
import { useQueryClient } from "@tanstack/react-query";
import { upsertToList } from "@/utils/cacheMutation";
import { CautionNote } from "@/components/ui/CautionNote";
import {
  MAX_PUBLICATION_TITLE,
  MAX_PUBLICATION_PUBLISHER,
  MAX_PUBLICATION_DOI,
  MAX_PUBLICATION_ISBN,
  MAX_PUBLICATION_URL,
  MAX_PUBLICATION_DOMAIN,
  MAX_PUBLICATION_ABSTRACT,
  MAX_PUBLICATION_VOLUME,
  MAX_PUBLICATION_ISSUE,
  MAX_PUBLICATION_PAGES,
} from "@/lib/constants";
import { getRichTextLength } from "@/lib/html";
import type { PublicationWithAuthor } from "@/types/cards";
import { FieldLabel } from "@/components/ui/FieldLabel";
import { TextField } from "@/components/ui/TextField";
import { PublicationLinkedPeopleFields } from "@/components/publications/PublicationLinkedPeopleFields";
import { KeywordChipsInput } from "@/components/publications/KeywordChipsInput";
import {
  PUBLICATION_TITLE_TIP,
  PUBLICATION_TYPE_TIP,
  PUBLICATION_YEAR_TIP,
  PUBLICATION_PUBLISHER_TIP,
  PUBLICATION_VOLUME_TIP,
  PUBLICATION_ISSUE_TIP,
  PUBLICATION_PAGES_TIP,
  PUBLICATION_DOI_TIP,
  PUBLICATION_ISBN_TIP,
  PUBLICATION_URL_TIP,
  PUBLICATION_KEYWORDS_TIP,
  PUBLICATION_DOMAIN_TIP,
  PUBLICATION_ABSTRACT_TIP,
} from "@/constants/tooltips";

export type PublicationFormValues = {
  title: string;
  authorNames: string[];
  publicationType: string;
  journalOrConference: string;
  publisher: string;
  year: string;
  volume: string;
  issue: string;
  pages: string;
  doi: string;
  isbn: string;
  url: string;
  keywords: string;
  domain: string;
  abstract: string;
  journalId: string;
  authorIds: string[];
};

const PUBLICATION_TYPES = [
  { value: "RESEARCH_PAPER", label: "Research Paper" },
  { value: "CONFERENCE_PROCEEDING", label: "Conference Proceeding" },
  { value: "PREPRINT", label: "Preprint" },
  { value: "BOOK", label: "Book" },
  { value: "BOOK_CHAPTER", label: "Book Chapter" },
  { value: "THESIS", label: "Thesis" },
  { value: "TECHNICAL_REPORT", label: "Technical Report" },
  { value: "OTHER", label: "Other" },
];

export default function PublicationForm({
  mode,
  publicationId,
  initialValues,
}: {
  mode: "create" | "edit";
  publicationId?: string;
  initialValues?: Partial<PublicationFormValues>;
}) {
  const router = useRouter();
  const initial = {
    title: initialValues?.title ?? "",
    authorNames: initialValues?.authorNames ?? [],
    publicationType: initialValues?.publicationType ?? "RESEARCH_PAPER",
    journalOrConference: initialValues?.journalOrConference ?? "",
    publisher: initialValues?.publisher ?? "",
    year: initialValues?.year ?? "",
    volume: initialValues?.volume ?? "",
    issue: initialValues?.issue ?? "",
    pages: initialValues?.pages ?? "",
    doi: initialValues?.doi ?? "",
    isbn: initialValues?.isbn ?? "",
    url: initialValues?.url ?? "",
    keywords: initialValues?.keywords ?? "",
    domain: initialValues?.domain ?? "",
    abstract: initialValues?.abstract ?? "",
    journalId: initialValues?.journalId ?? "",
    authorIds: initialValues?.authorIds ?? [],
  };

  const draftKey = mode === "edit" ? null : "draft_publication_create";
  const [draftFields, updateDraftField, resetDraft] = useFormDraft(
    draftKey,
    initial,
  );
  const queryClient = useQueryClient();

  const { submitting, submit } = useFormSubmit(
    mode !== "edit" ? resetDraft : undefined,
    {
      resetOnSuccess: mode !== "edit",
      successMessage:
        mode === "create"
          ? "Publication added successfully!"
          : "Publication updated successfully!",
      errorMessage:
        mode === "create"
          ? "Failed to add publication."
          : "Failed to update publication.",
      onSuccess: (response) => {
        if (response.success && response.data) {
          const data = response.data as PublicationWithAuthor;
          upsertToList<PublicationWithAuthor>(
            queryClient,
            ["publications"],
            data,
            mode,
          );
          queryClient.invalidateQueries({
            queryKey: ["profile-publications", data.authorId],
          });
          queryClient.invalidateQueries({
            queryKey: ["profile-publication-count", data.authorId],
          });
          router.push(`/publications/${data.id}`);
        }
      },
    },
  );

  const isAbstractOverLimit =
    getRichTextLength(draftFields.abstract ?? "") > MAX_PUBLICATION_ABSTRACT;
  const isMissingAuthors = draftFields.authorIds.length === 0;
  const isMissingAbstract =
    getRichTextLength(draftFields.abstract ?? "") === 0;
  const isFormOverLimit = isAbstractOverLimit;
  const [showValidationErrors, setShowValidationErrors] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (isFormOverLimit) return;
    if (isMissingAuthors || isMissingAbstract) {
      setShowValidationErrors(true);
      return;
    }

    const formData = new FormData(e.currentTarget);

    // Numeric fields: reject non-numeric input before it reaches the server.
    const rawVolume = formData.get("volume");
    const rawIssue = formData.get("issue");
    if (rawVolume !== null && rawVolume !== "" && Number.isNaN(Number(rawVolume))) {
      throw new Error("Volume must be a valid number.");
    }
    if (rawIssue !== null && rawIssue !== "" && Number.isNaN(Number(rawIssue))) {
      throw new Error("Issue must be a valid number.");
    }

    await submit(() => {
      if (mode === "edit" && publicationId) {
        return updatePublication(formData, publicationId);
      } else {
        return createPublication(formData);
      }
    });
  }

  return (
    <form
      onSubmit={onSubmit}
      className="sb-surface-strong flex flex-col gap-5 p-4 sm:p-6 md:p-10"
    >
      <CautionNote />
      {/* Title */}
      <TextField
        id="publication-title"
        name="title"
        label="Publication Title"
        tip={PUBLICATION_TITLE_TIP}
        maxLength={MAX_PUBLICATION_TITLE}
        placeholder="e.g., A Novel Approach to Natural Language Processing"
        required
        value={draftFields.title}
        onValueChange={(value) => updateDraftField("title", value)}
      />

      <div>
        <PublicationLinkedPeopleFields
          authorNames={draftFields.authorNames}
          journal={draftFields.journalOrConference}
          onAuthorNamesChange={(value) =>
            updateDraftField("authorNames", value)
          }
          onJournalChange={(value) => updateDraftField("journalOrConference", value)}
          authorIds={draftFields.authorIds}
          onAuthorIdsChange={(value) => updateDraftField("authorIds", value)}
          journalId={draftFields.journalId}
          onJournalIdChange={(value) => updateDraftField("journalId", value)}
          authorError={
            showValidationErrors && isMissingAuthors
              ? "Select at least one ScholarBase author before submitting."
              : null
          }
        />
      </div>

      {/* Publication Type & Year */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <FieldLabel tip={PUBLICATION_TYPE_TIP}>Publication Type</FieldLabel>
          <Select
            name="publicationType"
            className="sb-select"
            required
            value={draftFields.publicationType}
            onChange={(e) =>
              updateDraftField("publicationType", e.target.value)
            }
          >
            {PUBLICATION_TYPES.map((type) => (
              <option key={type.value} value={type.value}>
                {type.label}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <FieldLabel optional tip={PUBLICATION_YEAR_TIP}>Year</FieldLabel>
          <Select
            name="year"
            className="sb-select"
            value={draftFields.year}
            onChange={(e) => updateDraftField("year", e.target.value)}
          >
            <option value="">Select Year</option>
            {Array.from({ length: 2026 - 1950 + 1 }, (_, i) => 2026 - i).map(
              (year) => (
                <option key={year} value={year}>
                  {year}
                </option>
              ),
            )}
          </Select>
        </div>
      </div>

      {/* Publisher */}
      <TextField
        id="publication-publisher"
        name="publisher"
        label="Publisher"
        optional
        tip={PUBLICATION_PUBLISHER_TIP}
        maxLength={MAX_PUBLICATION_PUBLISHER}
        placeholder="e.g., Elsevier, Springer Nature"
        value={draftFields.publisher}
        onValueChange={(value) => updateDraftField("publisher", value)}
      />

      {/* Volume, Issue, Pages */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div>
          <FieldLabel optional tip={PUBLICATION_VOLUME_TIP}>Volume</FieldLabel>
          <input
            name="volume"
            placeholder="e.g., 42"
            className="sb-input"
            type="number"
            min={0}
            value={draftFields.volume}
            onChange={(e) => updateDraftField("volume", e.target.value.slice(0, MAX_PUBLICATION_VOLUME))}
          />
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {draftFields.volume.length}/{MAX_PUBLICATION_VOLUME} characters
          </div>

        </div>
        <div>
          <FieldLabel optional tip={PUBLICATION_ISSUE_TIP}>Issue</FieldLabel>
          <input
            name="issue"
            placeholder="e.g., 3"
            className="sb-input"
            type="number"
            min={0}
            value={draftFields.issue}
            onChange={(e) => updateDraftField("issue", e.target.value.slice(0, MAX_PUBLICATION_ISSUE))}
          />
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {draftFields.issue.length}/{MAX_PUBLICATION_ISSUE} characters
          </div>
        </div>
        <TextField
          id="publication-pages"
          name="pages"
          label="Pages"
          optional
          tip={PUBLICATION_PAGES_TIP}
          maxLength={MAX_PUBLICATION_PAGES}
          placeholder="e.g., 123-145"
          value={draftFields.pages}
          onValueChange={(value) => updateDraftField("pages", value)}
        />
      </div>

      {/* DOI & ISBN */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <TextField
          id="publication-doi"
          name="doi"
          label="DOI"
          optional
          tip={PUBLICATION_DOI_TIP}
          maxLength={MAX_PUBLICATION_DOI}
          placeholder="e.g., 10.1000/xyz123"
          value={draftFields.doi}
          onValueChange={(value) => updateDraftField("doi", value)}
        />
        <TextField
          id="publication-isbn"
          name="isbn"
          label="ISBN"
          optional
          tip={PUBLICATION_ISBN_TIP}
          maxLength={MAX_PUBLICATION_ISBN}
          placeholder="e.g., 978-0-123-45678-9"
          value={draftFields.isbn}
          onValueChange={(value) => updateDraftField("isbn", value)}
        />
      </div>

      {/* URL */}
      <TextField
        id="publication-url"
        name="url"
        label="URL"
        optional
        tip={PUBLICATION_URL_TIP}
        maxLength={MAX_PUBLICATION_URL}
        placeholder="https://..."
        value={draftFields.url}
        onValueChange={(value) => updateDraftField("url", value)}
      />

      {/* Keywords */}
      <div className="sb-surface-strong mb-4 sm:mb-6 flex flex-col gap-3 rounded-2xl border border-slate-200/70 p-4 sm:p-5 dark:border-slate-800">
        <FieldLabel optional tip={PUBLICATION_KEYWORDS_TIP}>
          Keywords
        </FieldLabel>
        <KeywordChipsInput
          value={draftFields.keywords}
          onChange={(joined) => updateDraftField("keywords", joined)}
        />
        <input type="hidden" name="keywords" value={draftFields.keywords} />
      </div>

      {/* Domain / Area */}
      <TextField
        id="publication-domain"
        name="domain"
        label="Domain / Area"
        optional
        tip={PUBLICATION_DOMAIN_TIP}
        maxLength={MAX_PUBLICATION_DOMAIN}
        placeholder="e.g., Computer Science, Physics"
        value={draftFields.domain}
        onValueChange={(value) => updateDraftField("domain", value)}
      />

      {/* Abstract */}
      <div>
        <FieldLabel tip={PUBLICATION_ABSTRACT_TIP}>
          Abstract / Description
        </FieldLabel>
        <Editor
          value={draftFields.abstract}
          onChange={(data) => updateDraftField("abstract", data)}
          maxLength={MAX_PUBLICATION_ABSTRACT}
        />
        {showValidationErrors && isMissingAbstract && (
          <p
            className="mt-2 text-sm text-red-600 dark:text-red-400"
            role="alert"
          >
            Abstract is required.
          </p>
        )}
        <input type="hidden" name="abstract" value={draftFields.abstract} />
      </div>

      <div className="mt-2 flex justify-end gap-3">
        <FormCancelButton />
        <SubmitBtnWithAuth
          className="sb-button-accent"
          disabled={submitting || isFormOverLimit}
        >
          {mode === "edit" ? "Save Changes" : "Add Publication"}
        </SubmitBtnWithAuth>
      </div>
    </form>
  );
}
