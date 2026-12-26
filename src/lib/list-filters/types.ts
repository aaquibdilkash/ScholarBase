/**
 * Declarative list filters.
 *
 * A module describes its filter surface as plain data ({@link FilterSpec}), and
 * the same description drives the URL state, the client UI, the Prisma `where`
 * for the catalogue, and the SQL predicates for the semantic matcher. Adding a
 * filter to a module is a config change, not a new component.
 *
 * Values are opaque strings chosen from {@link FilterOption} lists. The browser
 * never sends a column name: {@link FilterField.column} is read on the server
 * only, and every incoming value is validated against the options.
 */

/** One selectable value of a filter. */
export type FilterOption = {
  /** Serialized into the URL and sent to the server. Never a column name. */
  value: string;
  label: string;
  /** Optional one-line explanation shown under the label. */
  description?: string;
  /**
   * Database value when it differs from {@link value}. Prisma enums expose
   * their mapped name (`A_STAR`) while raw SQL sees the stored value (`A*`).
   */
  sqlValue?: string;
  /**
   * Database values this option stands for when one option covers several
   * (`Open access` -> Gold, Hybrid and Diamond). Overrides the single value.
   */
  matches?: readonly string[];
};

/** One filter a list page exposes. */
export type FilterField = {
  /** URL parameter name, and the key server code validates against. */
  key: string;
  label: string;
  options: readonly FilterOption[];
  /**
   * Prisma column this filter constrains. Read only by server code when it
   * builds a `where`; it is never accepted from the client.
   */
  column: string;
  /** Coerce `"true"` / `"false"` option values to booleans in Prisma/SQL. */
  valueType?: "boolean";
};

/** A module's complete filter surface. Plain data, safe to import client-side. */
export type FilterSpec = readonly FilterField[];

/** Whitelisted selections: field key -> selected option values. */
export type FilterValues = Record<string, string[]>;

/** The ordering every list falls back to; omitted from the URL. */
export const DEFAULT_SORT = "newest";

/**
 * One ordering a list can switch to.
 *
 * `orderBy` and `where` are read by the server list loader; the client only
 * sees `value` and `label`.
 */
export type ListSortOption = {
  value: string;
  label: string;
  orderBy?: Record<string, unknown> | Record<string, unknown>[];
  /**
   * Optional Prisma `where` fragment evaluated per request when this ordering
   * is active (for example, hiding opportunities whose deadline has passed).
   */
  where?: () => Record<string, unknown>;
};;
