/**
 * What a venue still needs before it may be published.
 *
 * A venue is created as a draft on purpose — it must not appear in the author
 * picker, the sitemap, or the public directory until a platform admin decides
 * it is ready. The readiness rules therefore live here, in one place, so the
 * publish action and the admin card can never disagree about what is missing
 * (a card that says "ready" while the action refuses is the bug this prevents).
 *
 * The returned strings are user-facing fragments: they are joined into
 * "Add … before publishing <name>." and listed on the draft card as-is.
 */
export type VenuePublishCandidate = {
  editorName: string | null;
  aimsAndScope: string | null;
  slug: string;
  /** Number of editorial board members on the venue. */
  boardMemberCount: number;
};

/** Shortest slug that is considered usable (matches the creation rule). */
const MIN_VENUE_SLUG = 3;

export function venuePublishRequirements(
  candidate: VenuePublishCandidate,
): string[] {
  const missing: string[] = [];

  if (!candidate.editorName?.trim()) missing.push("a named editor-in-chief");
  if (!candidate.aimsAndScope?.trim()) missing.push("aims & scope");
  if (candidate.boardMemberCount === 0) {
    missing.push("at least one editorial board member");
  }
  if (candidate.slug.length < MIN_VENUE_SLUG) missing.push("a valid slug");

  return missing;
}

export type IssnChecklistItem = {
  id: string;
  label: string;
  satisfied: boolean;
  hint: string;
};

/**
 * Advisory checklist matching CSIR-NIScPR / ISSN International Centre and DOAJ
 * website inspection criteria before an editor applies for an ISSN/e-ISSN.
 */
export function issnReadinessChecklist(candidate: {
  publisherLocation?: string | null;
  country?: string | null;
  language?: string | null;
  frequency?: string | null;
  medium?: string | null;
  startYear?: number | null;
  editorName?: string | null;
  editorAffiliation?: string | null;
  contactEmail?: string | null;
  aimsAndScope?: string | null;
  peerReviewPolicy?: string | null;
  ethicsPolicy?: string | null;
  boardMemberCount: number;
  publishedArticleCount: number;
}): IssnChecklistItem[] {
  return [
    {
      id: "publisher-address",
      label: "Publisher location & country",
      satisfied: Boolean(
        candidate.publisherLocation?.trim() && candidate.country?.trim(),
      ),
      hint: "Full city/state/postal location required to verify National ISSN Centre jurisdiction.",
    },
    {
      id: "serial-facts",
      label: "Frequency, format, language & start year",
      satisfied: Boolean(
        candidate.frequency?.trim() &&
          candidate.medium?.trim() &&
          candidate.language?.trim() &&
          candidate.startYear,
      ),
      hint: "Bibliographic metadata checked on the serial masthead.",
    },
    {
      id: "eic",
      label: "Named Editor-in-Chief with affiliation & contact email",
      satisfied: Boolean(
        candidate.editorName?.trim() &&
          candidate.editorAffiliation?.trim() &&
          candidate.contactEmail?.trim(),
      ),
      hint: "Editors and institutional accountability must be verifiable.",
    },
    {
      id: "board",
      label: "Editorial board with institutional diversity",
      satisfied: candidate.boardMemberCount >= 3,
      hint: "Include at least 3 named editors with affiliations, countries, and ORCID where possible.",
    },
    {
      id: "policies",
      label: "Aims & scope, peer-review, and ethics policies",
      satisfied: Boolean(
        candidate.aimsAndScope?.trim() &&
          candidate.peerReviewPolicy?.trim() &&
          candidate.ethicsPolicy?.trim(),
      ),
      hint: "Reviewers verify transparent peer review, plagiarism, and COPE alignment.",
    },
    {
      id: "content",
      label: "Inaugural issue content (5+ published articles)",
      satisfied: candidate.publishedArticleCount >= 5,
      hint: "Online serials generally need at least 5 live peer-reviewed articles before e-ISSN assignment.",
    },
  ];
}
