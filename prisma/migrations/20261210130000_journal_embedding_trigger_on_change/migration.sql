-- Re-embed a journal only when its embedding text can actually change.
--
-- `UPDATE OF` fires on the SET list, not on changed values, so the previous
-- trigger queued a job for every statement that mentioned a text column.
-- `openAlexRefreshData()` rewrites "title", "publisher" and "subjectArea" on
-- every scan tick, so the importer enqueued ~100 unchanged journals per minute.
-- The worker re-embedded them and deleted them at the same rate, which held the
-- outbox at a steady ~80k rows and kept journals with no vector yet at the back
-- of the queue.
--
-- A WHEN clause compares the watched columns, so no-op imports no longer queue
-- anything and the backlog can drain. Postgres forbids referencing OLD in an
-- INSERT trigger's condition, so inserts keep their own unconditional trigger.
-- The guarded list must stay identical to the UPDATE OF list plus "isDeleted":
-- a column edited without being guarded here would silently keep a stale
-- vector.

DROP TRIGGER IF EXISTS "Journal_embedding_enqueue_trg" ON "public"."Journal";
DROP TRIGGER IF EXISTS "Journal_embedding_insert_trg" ON "public"."Journal";

-- New journals always need a queued vector, and an empty projection must clear
-- whatever the default column holds.
CREATE TRIGGER "Journal_embedding_insert_trg"
BEFORE INSERT ON "public"."Journal"
FOR EACH ROW
EXECUTE FUNCTION "public"."enqueue_embedding_job"();

CREATE TRIGGER "Journal_embedding_enqueue_trg"
BEFORE UPDATE OF
    "title",
    "subjectArea",
    "about",
    "doajSubjects",
    "doajKeywords",
    "scopusSubjectAreas",
    "jcrDisciplines",
    "wosCategories",
    "scimagoCategories",
    "scimagoAreas",
    "publisher",
    "isDeleted"
ON "public"."Journal"
FOR EACH ROW
WHEN (
    OLD."title" IS DISTINCT FROM NEW."title"
    OR OLD."subjectArea" IS DISTINCT FROM NEW."subjectArea"
    OR OLD."about" IS DISTINCT FROM NEW."about"
    OR OLD."doajSubjects" IS DISTINCT FROM NEW."doajSubjects"
    OR OLD."doajKeywords" IS DISTINCT FROM NEW."doajKeywords"
    OR OLD."scopusSubjectAreas" IS DISTINCT FROM NEW."scopusSubjectAreas"
    OR OLD."jcrDisciplines" IS DISTINCT FROM NEW."jcrDisciplines"
    OR OLD."wosCategories" IS DISTINCT FROM NEW."wosCategories"
    OR OLD."scimagoCategories" IS DISTINCT FROM NEW."scimagoCategories"
    OR OLD."scimagoAreas" IS DISTINCT FROM NEW."scimagoAreas"
    OR OLD."publisher" IS DISTINCT FROM NEW."publisher"
    OR OLD."isDeleted" IS DISTINCT FROM NEW."isDeleted"
)
EXECUTE FUNCTION "public"."enqueue_embedding_job"();
