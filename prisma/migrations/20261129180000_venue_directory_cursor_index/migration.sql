-- Supports the stable venue-directory cursor ordering and filters.
CREATE INDEX "Venue_type_isPublished_isDemo_launchedAt_name_slug_idx"
  ON "Venue" ("type", "isPublished", "isDemo", "launchedAt" DESC, "name", "slug");
