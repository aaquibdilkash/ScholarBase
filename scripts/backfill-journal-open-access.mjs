#!/usr/bin/env node

/**
 * One-off backfill for `Journal.openAccess` from existing DOAJ / SCImago metadata.
 *
 * Only updates rows whose `openAccess` is still `'UNKNOWN'` so manually curated
 * values are never overwritten. Safe by default: runs in dry-run mode unless
 * `--apply` is explicitly passed.
 *
 * Usage:
 *   node scripts/backfill-journal-open-access.mjs            # dry run
 *   node scripts/backfill-journal-open-access.mjs --apply    # persist changes
 */
import pg from "pg";

const apply = process.argv.includes("--apply");
const connectionString = process.env.DIRECT_URL || process.env.DATABASE_URL;

if (!connectionString) {
  console.error("Missing DIRECT_URL or DATABASE_URL in environment.");
  process.exit(1);
}

const { Client } = pg;
const client = new Client({ connectionString });

try {
  await client.connect();

  const { rows: [counts] } = await client.query(`
    SELECT
      COUNT(*) FILTER (
        WHERE "scimagoOpenAccessDiamond" = true
      )::int AS diamond_count,
      COUNT(*) FILTER (
        WHERE COALESCE("scimagoOpenAccessDiamond", false) = false
          AND ("scimagoOpenAccess" = true OR "openAlexDoajListed" = true)
      )::int AS gold_count,
      COUNT(*) FILTER (
        WHERE COALESCE("scimagoOpenAccessDiamond", false) = false
          AND COALESCE("openAlexDoajListed", false) = false
          AND "scimagoOpenAccess" = false
      )::int AS closed_count
    FROM "public"."Journal"
    WHERE "openAccess" = 'UNKNOWN'
      AND "isDeleted" = false
  `);

  console.log(
    apply
      ? "Applying openAccess backfill..."
      : "Dry run (pass --apply to update rows):",
    counts,
  );

  if (!apply) {
    process.exit(0);
  }

  await client.query("BEGIN");

  const diamond = await client.query(`
    UPDATE "public"."Journal"
    SET "openAccess" = 'DIAMOND'
    WHERE "openAccess" = 'UNKNOWN'
      AND "isDeleted" = false
      AND "scimagoOpenAccessDiamond" = true
  `);

  const gold = await client.query(`
    UPDATE "public"."Journal"
    SET "openAccess" = 'GOLD'
    WHERE "openAccess" = 'UNKNOWN'
      AND "isDeleted" = false
      AND COALESCE("scimagoOpenAccessDiamond", false) = false
      AND ("scimagoOpenAccess" = true OR "openAlexDoajListed" = true)
  `);

  const closed = await client.query(`
    UPDATE "public"."Journal"
    SET "openAccess" = 'CLOSED'
    WHERE "openAccess" = 'UNKNOWN'
      AND "isDeleted" = false
      AND COALESCE("scimagoOpenAccessDiamond", false) = false
      AND COALESCE("openAlexDoajListed", false) = false
      AND "scimagoOpenAccess" = false
  `);

  await client.query("COMMIT");

  console.log("Backfill complete:", {
    diamondUpdated: diamond.rowCount ?? 0,
    goldUpdated: gold.rowCount ?? 0,
    closedUpdated: closed.rowCount ?? 0,
  });
} catch (error) {
  await client.query("ROLLBACK").catch(() => {});
  console.error("Backfill failed:", error);
  process.exitCode = 1;
} finally {
  await client.end().catch(() => {});
}
