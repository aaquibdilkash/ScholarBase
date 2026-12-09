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
    "wosCategories",
    "scimagoCategories",
    "scimagoAreas",
    "publisher",
    "isDeleted"
ON "public"."Journal"
FOR EACH ROW
EXECUTE FUNCTION "public"."enqueue_embedding_job"();
