-- Cover the stable ordering used by public archive cursor pages.
CREATE INDEX "Manuscript_venueId_status_publishedAt_createdAt_id_idx"
  ON "Manuscript" ("venueId", "status", "publishedAt" DESC, "createdAt" DESC, "id" DESC);

CREATE INDEX "ConferenceEdition_venueId_isPublished_year_term_id_idx"
  ON "ConferenceEdition" ("venueId", "isPublished", "year" DESC, "term" DESC, "id" DESC);
