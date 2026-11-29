-- Supports latest-per-manuscript/venue invitation reads without scanning the
-- complete append-only event history for one author's submissions page.
CREATE INDEX "ManuscriptEvent_manuscriptId_targetVenueId_createdAt_idx"
  ON "ManuscriptEvent" ("manuscriptId", "targetVenueId", "createdAt" DESC);
