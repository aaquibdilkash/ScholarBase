-- Durable retry state for the bounded Journal About worker.
-- A rejected response used to leave the row at the head of
-- `Journal_openalex_about_pending_idx`, so one journal that always produced an
-- invalid response blocked every later journal. Deferred rows are ordered by
-- their due time (nulls last), so they retry after the backoff without
-- starving the never-attempted backlog.
ALTER TABLE "public"."Journal"
  ADD COLUMN "aboutAttempts" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "aboutRetryAt" TIMESTAMP(3);

DROP INDEX "public"."Journal_openalex_about_pending_idx";

CREATE INDEX "Journal_openalex_about_pending_idx"
  ON "public"."Journal"("aboutRetryAt" ASC NULLS LAST, "createdAt" ASC, "id" ASC)
  WHERE "dataSource" = 'OPENALEX'
    AND "isDeleted" = false
    AND "isAnonymous" = false
    AND "about" IS NULL
    AND "aboutFetchedAt" IS NULL;
