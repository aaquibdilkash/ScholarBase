-- Consolidate Exams & Results under the singular Exam module and expand
-- Post Type into one unified ExamPostType lifecycle enum (dropping the
-- redundant Result Type sub-column).

-- 1. Enums
ALTER TYPE "public"."ResultKind" RENAME TO "ExamPostType";

ALTER TYPE "public"."ExamPostType" ADD VALUE IF NOT EXISTS 'CORRECTION_WINDOW';
ALTER TYPE "public"."ExamPostType" ADD VALUE IF NOT EXISTS 'EXAM_SCHEDULE';
ALTER TYPE "public"."ExamPostType" ADD VALUE IF NOT EXISTS 'CITY_INTIMATION';
ALTER TYPE "public"."ExamPostType" ADD VALUE IF NOT EXISTS 'ADMIT_CARD';
ALTER TYPE "public"."ExamPostType" ADD VALUE IF NOT EXISTS 'ANSWER_KEY';
ALTER TYPE "public"."ExamPostType" ADD VALUE IF NOT EXISTS 'CUTOFF';
ALTER TYPE "public"."ExamPostType" ADD VALUE IF NOT EXISTS 'COUNSELLING';
ALTER TYPE "public"."ExamPostType" ADD VALUE IF NOT EXISTS 'OTHER';

ALTER TYPE "public"."EmbeddingEntityType" RENAME VALUE 'RESULT' TO 'EXAM';

-- 2. Tables & columns
ALTER TABLE "public"."ExamsAndResults" RENAME TO "Exam";
ALTER TABLE "public"."ExamsAndResultsBookmark" RENAME TO "ExamBookmark";
ALTER TABLE "public"."ExamsAndResultsVote" RENAME TO "ExamVote";
ALTER TABLE "public"."ExamsAndResultsComment" RENAME TO "ExamComment";
ALTER TABLE "public"."ExamsAndResultsCommentVote" RENAME TO "ExamCommentVote";

DROP INDEX IF EXISTS "public"."ExamsAndResults_isDeleted_type_idx";

ALTER TABLE "public"."Exam"
  RENAME COLUMN "kind" TO "postType";
ALTER TABLE "public"."Exam"
  DROP COLUMN IF EXISTS "type";

ALTER TABLE "public"."ExamBookmark"
  RENAME COLUMN "examsAndResultsId" TO "examId";
ALTER TABLE "public"."ExamVote"
  RENAME COLUMN "examsAndResultsId" TO "examId";
ALTER TABLE "public"."ExamComment"
  RENAME COLUMN "examsAndResultsId" TO "examId";
ALTER TABLE "public"."User"
  RENAME COLUMN "resultCount" TO "examCount";

-- 3. Historical polymorphic references
UPDATE "public"."UserActivity"
SET "moduleType" = 'EXAM'
WHERE "moduleType" = 'RESULT';

UPDATE "public"."UserActivity"
SET "moduleType" = 'EXAM_COMMENT'
WHERE "moduleType" = 'RESULT_COMMENT';

UPDATE "public"."Report"
SET "module" = 'EXAM'
WHERE "module" = 'RESULT';

UPDATE "public"."Report"
SET "module" = 'EXAM_COMMENT'
WHERE "module" = 'RESULT_COMMENT';

UPDATE "public"."Appeal"
SET "module" = 'EXAM'
WHERE "module" = 'RESULT';

UPDATE "public"."Appeal"
SET "module" = 'EXAM_COMMENT'
WHERE "module" = 'RESULT_COMMENT';

UPDATE "public"."Notification"
SET "targetType" = 'exam'
WHERE lower("targetType") = 'result';

-- 4. Semantic embedding outbox trigger & function
DO $$
DECLARE
  function_definition TEXT;
BEGIN
  SELECT pg_get_functiondef('public.enqueue_embedding_job()'::regprocedure)
    INTO function_definition;
  function_definition := replace(
    replace(function_definition, 'ExamsAndResults', 'Exam'),
    'RESULT',
    'EXAM'
  );
  EXECUTE function_definition;
END $$;

DROP TRIGGER IF EXISTS "ExamsAndResults_embedding_enqueue_trg" ON "public"."Exam";
CREATE TRIGGER "Exam_embedding_enqueue_trg"
BEFORE INSERT OR UPDATE OF
  "title",
  "description",
  "category",
  "conductingBody",
  "session",
  "isDeleted"
ON "public"."Exam"
FOR EACH ROW
EXECUTE FUNCTION "public"."enqueue_embedding_job"();

-- 5. Keep Supabase cron SQL functions aligned if present and owned by this role.
-- If a function is managed by a separate Supabase owner role, update it with
-- the SQL in src/app/api/cron/update-trending/update-trending.md and
-- src/app/api/cron/trim-soft-deleted-posts/trim-soft-deleted-posts.sql.
DO $$
DECLARE
  fn_def TEXT;
BEGIN
  SELECT pg_get_functiondef('public.update_trending_scores()'::regprocedure)
    INTO fn_def;
  fn_def := replace(
    replace(fn_def, 'ExamsAndResults', 'Exam'),
    '"resultCount"',
    '"examCount"'
  );
  EXECUTE fn_def;
EXCEPTION
  WHEN undefined_function OR insufficient_privilege THEN
    RAISE NOTICE 'Skipping update_trending_scores() rewrite: %', SQLERRM;
END $$;

DO $$
DECLARE
  fn_def TEXT;
BEGIN
  SELECT pg_get_functiondef('public.purge_soft_deleted_records()'::regprocedure)
    INTO fn_def;
  fn_def := replace(
    replace(fn_def, 'ExamsAndResultsComment', 'ExamComment'),
    'ExamsAndResults',
    'Exam'
  );
  EXECUTE fn_def;
EXCEPTION
  WHEN undefined_function OR insufficient_privilege THEN
    RAISE NOTICE 'Skipping purge_soft_deleted_records() rewrite: %', SQLERRM;
END $$;

-- 6. Indexes
ALTER INDEX IF EXISTS "ExamsAndResults_createdAt_idx"
  RENAME TO "Exam_createdAt_idx";
ALTER INDEX IF EXISTS "ExamsAndResults_authorId_createdAt_idx"
  RENAME TO "Exam_authorId_createdAt_idx";
ALTER INDEX IF EXISTS "ExamsAndResults_trendingScore_idx"
  RENAME TO "Exam_trendingScore_idx";
ALTER INDEX IF EXISTS "ExamsAndResults_isDeleted_deadline_idx"
  RENAME TO "Exam_isDeleted_deadline_idx";
ALTER INDEX IF EXISTS "ExamsAndResults_isDeleted_kind_idx"
  RENAME TO "Exam_isDeleted_postType_idx";
ALTER INDEX IF EXISTS "ExamsAndResults_title_trgm_idx"
  RENAME TO "Exam_title_trgm_idx";
ALTER INDEX IF EXISTS "ExamsAndResults_description_trgm_idx"
  RENAME TO "Exam_description_trgm_idx";
ALTER INDEX IF EXISTS "ExamsAndResults_category_trgm_idx"
  RENAME TO "Exam_category_trgm_idx";
ALTER INDEX IF EXISTS "ExamsAndResults_conductingBody_trgm_idx"
  RENAME TO "Exam_conductingBody_trgm_idx";
ALTER INDEX IF EXISTS "ExamsAndResults_session_trgm_idx"
  RENAME TO "Exam_session_trgm_idx";
ALTER INDEX IF EXISTS "ExamsAndResults_embedding_hnsw_idx"
  RENAME TO "Exam_embedding_hnsw_idx";

ALTER INDEX IF EXISTS "ExamsAndResultsBookmark_examsAndResultsId_userId_key"
  RENAME TO "ExamBookmark_examId_userId_key";
ALTER INDEX IF EXISTS "ExamsAndResultsBookmark_userId_createdAt_idx"
  RENAME TO "ExamBookmark_userId_createdAt_idx";
ALTER INDEX IF EXISTS "ExamsAndResultsVote_examsAndResultsId_userId_key"
  RENAME TO "ExamVote_examId_userId_key";
ALTER INDEX IF EXISTS "ExamsAndResultsComment_examsAndResultsId_createdAt_idx"
  RENAME TO "ExamComment_examId_createdAt_idx";
ALTER INDEX IF EXISTS "ExamsAndResultsCommentVote_commentId_userId_key"
  RENAME TO "ExamCommentVote_commentId_userId_key";

-- 7. Constraints
ALTER TABLE "public"."Exam"
  RENAME CONSTRAINT "ExamsAndResults_pkey" TO "Exam_pkey";
ALTER TABLE "public"."Exam"
  RENAME CONSTRAINT "ExamsAndResults_authorId_fkey" TO "Exam_authorId_fkey";

ALTER TABLE "public"."ExamBookmark"
  RENAME CONSTRAINT "ExamsAndResultsBookmark_pkey" TO "ExamBookmark_pkey";
ALTER TABLE "public"."ExamBookmark"
  RENAME CONSTRAINT "ExamsAndResultsBookmark_examsAndResultsId_fkey" TO "ExamBookmark_examId_fkey";
ALTER TABLE "public"."ExamBookmark"
  RENAME CONSTRAINT "ExamsAndResultsBookmark_userId_fkey" TO "ExamBookmark_userId_fkey";

ALTER TABLE "public"."ExamVote"
  RENAME CONSTRAINT "ExamsAndResultsVote_pkey" TO "ExamVote_pkey";
ALTER TABLE "public"."ExamVote"
  RENAME CONSTRAINT "ExamsAndResultsVote_examsAndResultsId_fkey" TO "ExamVote_examId_fkey";
ALTER TABLE "public"."ExamVote"
  RENAME CONSTRAINT "ExamsAndResultsVote_userId_fkey" TO "ExamVote_userId_fkey";

ALTER TABLE "public"."ExamComment"
  RENAME CONSTRAINT "ExamsAndResultsComment_pkey" TO "ExamComment_pkey";
ALTER TABLE "public"."ExamComment"
  RENAME CONSTRAINT "ExamsAndResultsComment_examsAndResultsId_fkey" TO "ExamComment_examId_fkey";
ALTER TABLE "public"."ExamComment"
  RENAME CONSTRAINT "ExamsAndResultsComment_authorId_fkey" TO "ExamComment_authorId_fkey";
ALTER TABLE "public"."ExamComment"
  RENAME CONSTRAINT "ExamsAndResultsComment_parentId_fkey" TO "ExamComment_parentId_fkey";

ALTER TABLE "public"."ExamCommentVote"
  RENAME CONSTRAINT "ExamsAndResultsCommentVote_pkey" TO "ExamCommentVote_pkey";
ALTER TABLE "public"."ExamCommentVote"
  RENAME CONSTRAINT "ExamsAndResultsCommentVote_commentId_fkey" TO "ExamCommentVote_commentId_fkey";
ALTER TABLE "public"."ExamCommentVote"
  RENAME CONSTRAINT "ExamsAndResultsCommentVote_userId_fkey" TO "ExamCommentVote_userId_fkey";
