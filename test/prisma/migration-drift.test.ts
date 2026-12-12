import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

/**
 * Schema/migration drift guard.
 *
 * Production only ever reaches its database through `prisma migrate deploy`
 * (see `docs/prisma-coolify-migration-runbook.md`), so a field that exists in
 * `schema.prisma` but in no migration is invisible to Prisma Client until
 * something reads it — and then the page dies with P2022 at runtime, not at
 * build time.
 *
 * That is exactly how the reviewer conflict columns shipped: `ReviewTask` gained
 * `conflictDeclaredAt` and `conflictReason` in the schema, the review workspace
 * started selecting them, and no migration ever created them. The whole
 * editorial desk failed with "Something went wrong".
 *
 * The unit tier has no database, so this compares the schema against the
 * migration history as text. It is deliberately limited to what a missing
 * migration can break at runtime: tables, scalar columns, and enum values.
 * Indexes are not checked because expression/`pgvector` indexes are written as
 * raw SQL and their names are not derivable from the schema.
 */

const MIGRATIONS_DIR = join("prisma", "migrations");
const SCHEMA_DIR = join("prisma", "schema");

const schema = readdirSync(SCHEMA_DIR)
  .filter((entry) => entry.endsWith(".prisma"))
  .sort()
  .map((entry) => readFileSync(join(SCHEMA_DIR, entry), "utf8"))
  .join("\n");

/** Every `model X { ... }` or `enum X { ... }` body in the schema. */
function blocks(kind: "model" | "enum"): { name: string; body: string }[] {
  const pattern = new RegExp(`^${kind}\\s+(\\w+)\\s*\\{([\\s\\S]*?)^\\}`, "gm");
  return [...schema.matchAll(pattern)].map(([, name, body]) => ({ name, body }));
}

const models = blocks("model");
const enums = blocks("enum");
const modelNames = new Set(models.map((model) => model.name));

/** Every migration, in the order `migrate deploy` applies them. */
const migrationsSql = readdirSync(MIGRATIONS_DIR)
  .filter((entry) => statSync(join(MIGRATIONS_DIR, entry)).isDirectory())
  .sort()
  .map((entry) => join(MIGRATIONS_DIR, entry, "migration.sql"))
  .filter(existsSync)
  .map((path) => readFileSync(path, "utf8"))
  .join("\n");

/** Scalar fields of a model: a column, minus relation fields. */
function columns({ body }: { body: string }): string[] {
  return body
    .split("\n")
    .filter((line) => !/^\s*(@@|\/\/)/.test(line))
    .map((line) => line.match(/^\s+(\w+)\s+(\w+)/))
    .filter((match): match is RegExpMatchArray => Boolean(match))
    .filter(([, , type]) => !modelNames.has(type))
    .map(([, field]) => field);
}

/** Enum member names, mapped through `@map` because that is the stored value. */
function enumValues({ body }: { body: string }): string[] {
  return body
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("//") && !line.startsWith("@@"))
    .map((line) => line.match(/^(\w+)(?:\s+@map\("([^"]+)"\))?/))
    .filter((match): match is RegExpMatchArray => Boolean(match))
    .map(([, value, mapped]) => mapped ?? value);
}

function quote(value: string): string {
  return `'${value.replace(/'/g, "''")}'`;
}

describe("prisma schema vs migration history", () => {
  it("creates every model's table", () => {
    const missing = models
      .filter(({ name }) => !migrationsSql.includes(`"${name}"`))
      .map(({ name }) => name);

    expect(missing, `models with no CREATE TABLE in prisma/migrations:\n${missing.join("\n")}`).toEqual([]);
  });

  it("creates every scalar column", () => {
    const missing: string[] = [];

    for (const model of models) {
      for (const column of columns(model)) {
        if (!migrationsSql.includes(`"${column}"`)) {
          missing.push(`${model.name}.${column}`);
        }
      }
    }

    expect(
      missing,
      `columns in schema.prisma that no migration creates:\n${missing.join("\n")}`,
    ).toEqual([]);
  });

  it("creates every enum value", () => {
    const missing: string[] = [];

    for (const enumeration of enums) {
      for (const value of enumValues(enumeration)) {
        if (!migrationsSql.includes(quote(value))) {
          missing.push(`${enumeration.name}.${value}`);
        }
      }
    }

    expect(
      missing,
      `enum values in schema.prisma that no migration creates:\n${missing.join("\n")}`,
    ).toEqual([]);
  });
});
