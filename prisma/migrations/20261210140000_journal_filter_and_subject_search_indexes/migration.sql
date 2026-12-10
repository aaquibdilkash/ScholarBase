-- Filter indexes for the Journal Finder catalogue and abstract matcher.
--
-- Every list read filters `isDeleted = false`, so these are partial indexes on
-- live rows only: smaller, and usable by the planner for exactly the queries
-- the filter bar issues. Single-column btrees are enough for equality/IN
-- filters; add composites only if EXPLAIN shows a sort or bitmap blowup.
CREATE INDEX IF NOT EXISTS "Journal_scopusIndexStatus_live_idx"
  ON "public"."Journal" ("scopusIndexStatus")
  WHERE "isDeleted" = false;

CREATE INDEX IF NOT EXISTS "Journal_wosIndex_live_idx"
  ON "public"."Journal" ("wosIndex")
  WHERE "isDeleted" = false;

CREATE INDEX IF NOT EXISTS "Journal_abdcRanking_live_idx"
  ON "public"."Journal" ("abdcRanking")
  WHERE "isDeleted" = false;

CREATE INDEX IF NOT EXISTS "Journal_jcrQuartile_live_idx"
  ON "public"."Journal" ("jcrQuartile")
  WHERE "isDeleted" = false;

CREATE INDEX IF NOT EXISTS "Journal_sjrQuartile_live_idx"
  ON "public"."Journal" ("sjrQuartile")
  WHERE "isDeleted" = false;

CREATE INDEX IF NOT EXISTS "Journal_openAccess_live_idx"
  ON "public"."Journal" ("openAccess")
  WHERE "isDeleted" = false;

-- `subjectArea` is now a declared free-text search field. The shared trigram
-- contract requires one index per declared field, like title and publisher.
CREATE INDEX IF NOT EXISTS "Journal_subjectArea_trgm_idx"
  ON "public"."Journal" USING gin ("subjectArea" gin_trgm_ops);
