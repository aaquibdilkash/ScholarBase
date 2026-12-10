/**
 * Turns whitelisted filter values into a Prisma `where` fragment.
 *
 * The column names come from the module's {@link FilterSpec}, never from the
 * request, so a client can only choose among declared options. Options that
 * expand to several stored values ("Open access") become one `IN` list.
 */
import { parseFilterValues } from "./parse";
import type { FilterSpec } from "./types";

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
      clauses.push({ [field.column]: { in: databaseValues } });
    }
  }

  if (clauses.length === 0) return {};
  if (clauses.length === 1) return clauses[0];
  return { AND: clauses };
}
