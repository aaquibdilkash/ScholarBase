-- Reviewer conflict declarations were added to `ReviewTask` in the schema
-- (commit "closed publication gaps") without a migration, so `migrate deploy`
-- never created them and every read of a review task failed with P2022:
--
--   The column `ReviewTask.conflictDeclaredAt` does not exist in the current database.
--
-- `IF NOT EXISTS` keeps this deployable on databases where the columns were
-- created by hand or by a local `prisma db push`.
ALTER TABLE "ReviewTask"
    ADD COLUMN IF NOT EXISTS "conflictDeclaredAt" TIMESTAMP(3),
    ADD COLUMN IF NOT EXISTS "conflictReason" TEXT;

CREATE INDEX IF NOT EXISTS "ReviewTask_manuscriptId_reviewerId_conflictDeclaredAt_idx"
    ON "ReviewTask"("manuscriptId", "reviewerId", "conflictDeclaredAt");
