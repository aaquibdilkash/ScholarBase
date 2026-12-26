/**
 * Turns whitelisted filter values into a Prisma `where` fragment.
 *
 * The column names come from the module's {@link FilterSpec}, never from the
 * request, so a client can only choose among declared options. Options that
 * expand to several stored values ("Open access") become one `IN` list.
 */
import { parseFilterValues } from "./parse";
import type { FilterSpec } from "./types";

/**
 * Combines non-empty Prisma `where` fragments with `AND` so top-level `OR` /
 * `AND` keys from separate fragments never overwrite one another.
 */
export function andWhereClauses(
  ...clauses: readonly Record<string, unknown>[]
): Record<string, unknown> {
  const active = clauses.filter((clause) => Object.keys(clause).length > 0);
  if (active.length === 0) return {};
  if (active.length === 1) return active[0];
  return { AND: active };
}

export function buildFilterWhere(
  spec: FilterSpec,
  input: unknown,
): Record<string, unknown> {
  const values = parseFilterValues(spec, input);
  const clauses: Record<string, unknown>[] = [];

  for (const field of spec) {
    const selected = values[field.key];
    if (!selected || selected.length === 0) continue;

    const databaseValues = [
      ...new Set(
        field.options
          .filter((option) => selected.includes(option.value))
          .flatMap((option) => option.matches ?? [option.value]),
      ),
    ];
    if (databaseValues.length > 0) {
      if (field.valueType === "boolean") {
        const boolValues = databaseValues
          .filter((value) => value === "true" || value === "false")
          .map((value) => value === "true");
        if (boolValues.length === 1) {
          clauses.push({ [field.column]: boolValues[0] });
        } else if (boolValues.length > 1) {
          clauses.push({ [field.column]: { in: boolValues } });
        }
      } else {
        clauses.push({ [field.column]: { in: databaseValues } });
      }
    }
  }

  return andWhereClauses(...clauses);
}
