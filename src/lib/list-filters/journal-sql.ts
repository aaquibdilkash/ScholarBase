/**
 * SQL predicates for Journal Finder's semantic query.
 *
 * The catalogue uses Prisma `where`; the abstract matcher orders by vector
 * distance, so it needs raw SQL. Both read the same {@link JOURNAL_FILTER_SPEC}
 * and validate values the same way, so the two surfaces cannot drift.
 *
 * Column identifiers are written out here, never interpolated from a request:
 * a client value only ever reaches the query as a bound parameter.
 */
import { Prisma } from "@prisma/client";

import { JOURNAL_FILTER_SPEC } from "./journal";
import { parseFilterValues } from "./parse";
import type { FilterSpec } from "./types";

const SPEC: FilterSpec = JOURNAL_FILTER_SPEC;

const COLUMN_SQL: Record<string, Prisma.Sql> = {
  scopusIndexStatus: Prisma.sql`journal."scopusIndexStatus"::text`,
  wosIndex: Prisma.sql`journal."wosIndex"::text`,
  jcrQuartile: Prisma.sql`journal."jcrQuartile"::text`,
  sjrQuartile: Prisma.sql`journal."sjrQuartile"::text`,
  abdcRanking: Prisma.sql`journal."abdcRanking"::text`,
  openAccess: Prisma.sql`journal."openAccess"::text`,
  openAlexDoajListed: Prisma.sql`journal."openAlexDoajListed"`,
  doajHasWaiverPolicy: Prisma.sql`journal."doajHasWaiverPolicy"`,
};

/** Columns with a SQL fragment. Exported for the alignment test. */
export const JOURNAL_FILTER_SQL_COLUMNS = Object.keys(COLUMN_SQL);

/**
 * Returns `Prisma.empty` or `AND <clause> [AND <clause>]`, ready to append to
 * the matcher's existing WHERE block.
 */
export function buildJournalFilterSql(input: unknown): Prisma.Sql {
  const values = parseFilterValues(SPEC, input);
  const clauses: Prisma.Sql[] = [];

  for (const field of SPEC) {
    const selected = values[field.key];
    if (!selected || selected.length === 0) continue;

    const columnSql = COLUMN_SQL[field.column];
    if (!columnSql) continue;

    // Prisma enum names are not always the stored value (`A_STAR` is `A*`),
    // and one option may stand for several stored values ("Indexed").
    const sqlValues = field.options
      .filter((option) => selected.includes(option.value))
      .flatMap((option) => option.matches ?? [option.sqlValue ?? option.value]);
    if (sqlValues.length === 0) continue;

    if (field.valueType === "boolean") {
      const boolValues = [...new Set(sqlValues)]
        .filter((value) => value === "true" || value === "false")
        .map((value) => value === "true");
      if (boolValues.length > 0) {
        clauses.push(
          Prisma.sql`${columnSql} IN (${Prisma.join(boolValues)})`,
        );
      }
      continue;
    }

    clauses.push(
      Prisma.sql`${columnSql} IN (${Prisma.join([...new Set(sqlValues)])})`,
    );
  }

  if (clauses.length === 0) return Prisma.empty;
  return Prisma.sql`AND ${Prisma.join(clauses, " AND ")}`;
}
