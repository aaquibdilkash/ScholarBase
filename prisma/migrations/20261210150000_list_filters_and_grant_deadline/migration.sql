-- List controls for the opportunity modules (filters + deadline ordering).
--
-- `isDeleted` leads every index so one btree serves both the soft-delete
-- predicate and the filter/sort that follows it. Deadline indexes are plain
-- ASC: Postgres stores NULLS LAST for ascending order, which is exactly the
-- "rolling/undated entries last" ordering the UI asks for.
ALTER TABLE "public"."ResearchGrant"
  ADD COLUMN "deadline" TIMESTAMP(3),
  ADD COLUMN "deadlineLabel" TEXT,
  ADD COLUMN "eligibility" TEXT;

CREATE INDEX IF NOT EXISTS "Admission_isDeleted_deadline_idx"
  ON "public"."Admission"("isDeleted" ASC, "deadline" ASC);
CREATE INDEX IF NOT EXISTS "Admission_isDeleted_level_idx"
  ON "public"."Admission"("isDeleted" ASC, "level" ASC);

CREATE INDEX IF NOT EXISTS "AcademicPosition_isDeleted_deadline_idx"
  ON "public"."AcademicPosition"("isDeleted" ASC, "deadline" ASC);
CREATE INDEX IF NOT EXISTS "AcademicPosition_isDeleted_startDate_idx"
  ON "public"."AcademicPosition"("isDeleted" ASC, "startDate" ASC);
CREATE INDEX IF NOT EXISTS "AcademicPosition_isDeleted_positionType_idx"
  ON "public"."AcademicPosition"("isDeleted" ASC, "positionType" ASC);
CREATE INDEX IF NOT EXISTS "AcademicPosition_isDeleted_employmentType_idx"
  ON "public"."AcademicPosition"("isDeleted" ASC, "employmentType" ASC);

CREATE INDEX IF NOT EXISTS "CallForPaper_isDeleted_deadline_idx"
  ON "public"."CallForPaper"("isDeleted" ASC, "deadline" ASC);
CREATE INDEX IF NOT EXISTS "CallForPaper_isDeleted_eventDate_idx"
  ON "public"."CallForPaper"("isDeleted" ASC, "eventDate" ASC);
CREATE INDEX IF NOT EXISTS "CallForPaper_isDeleted_category_idx"
  ON "public"."CallForPaper"("isDeleted" ASC, "category" ASC);

CREATE INDEX IF NOT EXISTS "ExamsAndResults_isDeleted_deadline_idx"
  ON "public"."ExamsAndResults"("isDeleted" ASC, "deadline" ASC);
CREATE INDEX IF NOT EXISTS "ExamsAndResults_isDeleted_kind_idx"
  ON "public"."ExamsAndResults"("isDeleted" ASC, "kind" ASC);
CREATE INDEX IF NOT EXISTS "ExamsAndResults_isDeleted_type_idx"
  ON "public"."ExamsAndResults"("isDeleted" ASC, "type" ASC);

CREATE INDEX IF NOT EXISTS "ResearchGrant_isDeleted_deadline_idx"
  ON "public"."ResearchGrant"("isDeleted" ASC, "deadline" ASC);
