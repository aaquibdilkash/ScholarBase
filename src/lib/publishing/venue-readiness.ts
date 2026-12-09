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
