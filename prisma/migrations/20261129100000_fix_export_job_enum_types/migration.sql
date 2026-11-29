-- The initial ExportJob migration created these columns as TEXT while the
-- Prisma schema defines them as PostgreSQL enums. Create the enum types and
-- convert the existing columns without changing any rows.
DO $$
BEGIN
    CREATE TYPE "ExportJobKind" AS ENUM ('SURVEY', 'NETNOKIT');
EXCEPTION
    WHEN duplicate_object THEN NULL;
END
$$;

DO $$
BEGIN
    CREATE TYPE "ExportJobStatus" AS ENUM ('QUEUED', 'RUNNING', 'DONE', 'FAILED');
EXCEPTION
    WHEN duplicate_object THEN NULL;
END
$$;

ALTER TABLE "ExportJob"
    ALTER COLUMN "kind" TYPE "ExportJobKind"
        USING "kind"::text::"ExportJobKind",
    ALTER COLUMN "status" DROP DEFAULT,
    ALTER COLUMN "status" TYPE "ExportJobStatus"
        USING "status"::text::"ExportJobStatus",
    ALTER COLUMN "status" SET DEFAULT 'QUEUED'::"ExportJobStatus";
