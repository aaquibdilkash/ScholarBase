/**
 * `relatedContent` is passed from a Server Component to a Client Component, so
 * Next serialises the element as a one-item array. React then requires an
 * explicit key on that element; without one the browser logs
 * "Each child in a list should have a unique key prop".
 *
 * Source-level on purpose: the pages are async Server Components that need a
 * database, and the regression is the missing key on the JSX element itself.
 * Every route under `src/app` is scanned so a new detail page cannot reintroduce
 * the warning unnoticed.
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

function tsxFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return tsxFiles(path);
    return entry.name.endsWith(".tsx") ? [path] : [];
  });
}

describe("RelatedContent passed as a relatedContent prop", () => {
  it("gives every element an explicit key", () => {
    const offenders: string[] = [];

    for (const file of tsxFiles("src/app")) {
      const source = readFileSync(file, "utf8");
      const props =
        source.match(
          /relatedContent=\{[\s\S]*?<RelatedContent[\s\S]*?\/>\s*\}/g,
        ) ?? [];

      for (const prop of props) {
        if (!/<RelatedContent\s+key=/.test(prop)) offenders.push(file);
      }
    }

    expect(offenders).toEqual([]);
  });
});
