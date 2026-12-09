-- Re-enqueue journals whose embedding text gained Web of Science categories.
--
-- The Journal embedding trigger watches "wosCategories", so imports and edits
-- made after the 20261209130000 migration queue their own re-embedding. This
-- script covers the rows enriched before that migration: their vectors do not
-- contain the WoS terms. It also gives WoS-only journals (no about, DOAJ,
-- Scopus, JCR or SCImago metadata) their first vector.
--
-- Only WoS-listed journals are touched. The rest of the catalogue has no WoS
-- text, so its projection is unchanged and must not be re-embedded. Run this
-- after `prisma migrate deploy` has installed the trigger migration and the
-- OpenAlex source backfill has settled:
--
--   psql "$DIRECT_URL" -f scripts/backfill-journal-wos-embeddings.sql
--
-- Vectors are not cleared, so journals stay searchable while the worker
-- replaces them. The version bump coalesces with job rows queued by the
-- trigger, and re-running the script is safe.

\echo 'Enqueuing WoS-categorised journals (Journal)'
INSERT INTO "public"."EmbeddingJob" AS job (
    "id",
    "entityType",
    "entityId",
    "createdAt",
    "updatedAt"
)
SELECT
    gen_random_uuid()::text,
    'JOURNAL',
    journal."id",
    now(),
    now()
FROM "public"."Journal" AS journal
WHERE journal."isDeleted" = false
  AND cardinality(journal."wosCategories") > 0
ON CONFLICT ("entityType", "entityId") DO UPDATE SET
    "runAt" = now(),
    "attempts" = 0,
    "lastError" = NULL,
    "version" = job."version" + 1,
    "lockedAt" = NULL,
    "updatedAt" = now();
