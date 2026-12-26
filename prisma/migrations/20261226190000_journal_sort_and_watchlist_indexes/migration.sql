-- Partial indexes matching JOURNAL_SORTS and /journal-finder/watchlist so
-- sorting/filtering 185k+ journals stays index-backed without full scans.

CREATE INDEX IF NOT EXISTS "Journal_jcrImpactFactor_live_idx"
  ON "public"."Journal" ("jcrImpactFactor" DESC, "createdAt" DESC)
  WHERE "isDeleted" = false AND "jcrImpactFactor" IS NOT NULL;

CREATE INDEX IF NOT EXISTS "Journal_sjrScore_live_idx"
  ON "public"."Journal" ("sjrScore" DESC, "createdAt" DESC)
  WHERE "isDeleted" = false AND "sjrScore" IS NOT NULL;

CREATE INDEX IF NOT EXISTS "Journal_citeScore_live_idx"
  ON "public"."Journal" ("citeScore" DESC, "createdAt" DESC)
  WHERE "isDeleted" = false AND "citeScore" IS NOT NULL;

CREATE INDEX IF NOT EXISTS "Journal_reviewCount_live_idx"
  ON "public"."Journal" ("reviewCount" DESC, "createdAt" DESC)
  WHERE "isDeleted" = false AND "reviewCount" > 0;

CREATE INDEX IF NOT EXISTS "Journal_scopus_stale_watchlist_idx"
  ON "public"."Journal" ("updatedAt" DESC, "title" ASC)
  WHERE "isDeleted" = false AND "scopusIndexStatus" = 'STALE';
