ALTER TABLE "AcademicPosition"
ADD COLUMN "isRolling" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "AcademicPosition"
ALTER COLUMN "deadline" DROP NOT NULL;
