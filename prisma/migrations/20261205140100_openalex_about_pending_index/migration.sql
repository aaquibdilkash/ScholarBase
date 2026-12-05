CREATE INDEX "Journal_openalex_about_pending_idx"
  ON "public"."Journal"("createdAt" ASC, "id" ASC)
  WHERE "dataSource" = 'OPENALEX'
    AND "isDeleted" = false
    AND "isAnonymous" = false
    AND "about" IS NULL
    AND "aboutFetchedAt" IS NULL;
