DROP TRIGGER IF EXISTS "Journal_embedding_enqueue_trg" ON "public"."Journal";

CREATE TRIGGER "Journal_embedding_enqueue_trg"
BEFORE INSERT OR UPDATE OF
    "title",
    "subjectArea",
    "about",
    "doajSubjects",
    "doajKeywords",
    "scopusSubjectAreas",
    "jcrDisciplines",
    "scimagoCategories",
    "scimagoAreas",
    "publisher",
    "isDeleted"
ON "public"."Journal"
FOR EACH ROW
EXECUTE FUNCTION "public"."enqueue_embedding_job"();

-- Existing vectors do not include the new journal-fit metadata. Clear them
-- before queuing a rebuild so stale vectors cannot appear in finder results.
UPDATE "public"."Journal"
SET "embedding" = NULL
WHERE "isDeleted" = false
  AND "embedding" IS NOT NULL;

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
ON CONFLICT ("entityType", "entityId") DO UPDATE SET
    "runAt" = now(),
    "attempts" = 0,
    "lastError" = NULL,
    "version" = job."version" + 1,
    "lockedAt" = NULL,
    "updatedAt" = now();
