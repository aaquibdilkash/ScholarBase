import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  MODEL_MAP,
  COMMENT_MODEL_MAP,
  COMMENT_MODERATION_SELECT,
  COMMENT_TOP_LEVEL,
  AUTHOR_COUNT_FIELD,
  CONTENT_TARGET_TYPE,
  ANONYMOUS_CONTENT_TYPES,
  MODERATION_LIST_KEY,
  FREEZE_ONLY_CONTENT_TYPES,
} from "@/lib/moderation-config";
import { CONTENT_LIST_CONFIGS } from "@/lib/tri-split/modules/registry";
import { SECTION_CONTENT_TYPES } from "@/lib/adminConfig";
import { MODULE_TO_CONTENT_TYPE } from "@/lib/constants";

/**
 * Cross-map consistency guard.
 *
 * The admin DELETE/RECOVER branches used to gate the reputation reversal on
 * `AUTHOR_COUNT_FIELD`, so a content type missing from that map silently lost
 * BOTH the reputation reversal and the counter change. Courses and research
 * grants were missing until 2026-09-30: deleting one kept the author's
 * reputation, and recovering one (after a normal delete) never re-granted it.
 *
 * There are now four registries that must agree — the moderation registry
 * (`MODEL_MAP`), the counter map, the admin UI's `SECTION_CONTENT_TYPES`, and
 * the report-module normaliser `MODULE_TO_CONTENT_TYPE`. This file turns their
 * agreement into a CI check instead of a memory test.
 */

const KNOWN_CONTENT_TYPES = new Set([
  ...Object.keys(MODEL_MAP),
  ...Object.keys(COMMENT_MODEL_MAP),
  ...FREEZE_ONLY_CONTENT_TYPES,
]);

/** Field names declared on a Prisma model, keyed case-insensitively. */
function schemaFields(model: string): Set<string> {
  const schemaDir = join(process.cwd(), "prisma", "schema");
  const schema = readdirSync(schemaDir)
    .filter((file) => file.endsWith(".prisma"))
    .sort()
    .map((file) => readFileSync(join(schemaDir, file), "utf8"))
    .join("\n");
  const match = new RegExp(`^model\\s+${model}\\s*\\{`, "im").exec(schema);
  if (!match) return new Set();
  const body = schema.slice(
    match.index + match[0].length,
    schema.indexOf("\n}", match.index),
  );
  return new Set(
    [...body.matchAll(/^\s{2}(\w+)\s+\S/gm)].map((field) => field[1]),
  );
}

describe("admin moderation registry: key sets stay in lockstep", () => {
  it("every moderatable content type has an author count field", () => {
    const missing = Object.keys(MODEL_MAP).filter(
      (key) => !(key in AUTHOR_COUNT_FIELD),
    );
    expect(
      missing,
      "a missing AUTHOR_COUNT_FIELD key silently skipped the reputation " +
        "reversal AND the counter change on admin delete/recover",
    ).toEqual([]);
  });

  it("AUTHOR_COUNT_FIELD has no orphaned keys", () => {
    const orphans = Object.keys(AUTHOR_COUNT_FIELD).filter(
      (key) => !(key in MODEL_MAP),
    );
    expect(orphans, "counted a content type moderation cannot act on").toEqual([]);
  });

  it("SCHOLAR_PROFILE is the only null count field", () => {
    expect(AUTHOR_COUNT_FIELD.SCHOLAR_PROFILE).toBeNull();
    const nulls = Object.entries(AUTHOR_COUNT_FIELD)
      .filter(([, value]) => value === null)
      .map(([key]) => key);
    expect(nulls).toEqual(["SCHOLAR_PROFILE"]);
  });

  it("every comment type declares its top-level parent", () => {
    const missing = Object.keys(COMMENT_MODEL_MAP).filter(
      (key) => !(key in COMMENT_TOP_LEVEL),
    );
    expect(
      missing,
      "without a parent the recover path cannot restore totalComments/totalReplies",
    ).toEqual([]);
  });

  it("comment parents resolve to real content models", () => {
    const contentModels = new Set(Object.values(MODEL_MAP).map((m) => m.model));
    const bogus = Object.entries(COMMENT_TOP_LEVEL)
      .filter(([, cfg]) => !contentModels.has(cfg.model))
      .map(([key]) => key);
    expect(bogus).toEqual([]);
  });

  it("every content type has a notification target type", () => {
    const missing = [...KNOWN_CONTENT_TYPES].filter(
      (key) => !(key in CONTENT_TARGET_TYPE),
    );
    expect(
      missing,
      "a missing CONTENT_TARGET_TYPE makes the moderation notification unlinkable",
    ).toEqual([]);
  });

  it("every admin UI section resolves to a known content type", () => {
    const unknown = Object.entries(SECTION_CONTENT_TYPES)
      .filter(([, value]) => !KNOWN_CONTENT_TYPES.has(value))
      .map(([section, value]) => `${section} -> ${value}`);
    expect(
      unknown,
      "the admin panel would throw 'Invalid content type' on these sections",
    ).toEqual([]);
  });

  it("every report/appeal module normalises to a known content type", () => {
    const unknown = Object.entries(MODULE_TO_CONTENT_TYPE)
      .filter(([, value]) => !KNOWN_CONTENT_TYPES.has(value))
      .map(([module, value]) => `${module} -> ${value}`);
    expect(
      unknown,
      "appeals carry a report module; an unknown value throws in moderateContent",
    ).toEqual([]);
  });

  it("freeze-only content types stay out of the delete/recover matrix", () => {
    for (const type of FREEZE_ONLY_CONTENT_TYPES) {
      // Group conversations have no authorId, no isDeleted column and no
      // cached public list. Routing them through the generic maps would make
      // the DELETE/RECOVER branches select or write columns that don't exist.
      expect(MODEL_MAP[type], type).toBeUndefined();
      expect(AUTHOR_COUNT_FIELD[type], type).toBeUndefined();
      expect(MODERATION_LIST_KEY[type], type).toBeUndefined();
      expect(CONTENT_TARGET_TYPE[type], type).toBeDefined();
    }
  });

  it("anonymous content types are real content types with a counter", () => {
    for (const type of ANONYMOUS_CONTENT_TYPES) {
      expect(MODEL_MAP[type], type).toBeDefined();
      expect(AUTHOR_COUNT_FIELD[type], type).toBeDefined();
    }
  });

  it("every comment moderation select field exists on every comment table", () => {
    const selected = Object.keys(COMMENT_MODERATION_SELECT);
    for (const { model } of Object.values(COMMENT_MODEL_MAP)) {
      const available = schemaFields(model);
      const missing = selected.filter((field) => !available.has(field));
      expect(
        missing,
        `${model} has no ${missing.join(", ")} — Prisma rejects the whole ` +
          "DELETE/RECOVER transaction, so the admin action 500s",
      ).toEqual([]);
    }
  });

  it("every moderatable content type maps to a cached list tag", () => {
    const missing = Object.keys(MODEL_MAP).filter(
      (type) => !(type in MODERATION_LIST_KEY),
    );
    expect(
      missing,
      "moderation would change isDeleted/isFrozen but leave the cached list " +
        "stale for the full 5-minute TTL",
    ).toEqual([]);
  });

  it("every moderation list tag is a real registry list", () => {
    const bogus = Object.entries(MODERATION_LIST_KEY)
      .filter(([, listKey]) => !(listKey in CONTENT_LIST_CONFIGS))
      .map(([type, listKey]) => `${type} -> ${listKey}`);
    expect(bogus, "revalidateContent would throw on an unknown list key").toEqual(
      [],
    );
  });

  it("THE REGRESSION: courses, grants and journal reviews are moderatable", () => {
    expect(MODEL_MAP.course).toEqual({ model: "course" });
    expect(AUTHOR_COUNT_FIELD.course).toBe("courseCount");
    expect(MODEL_MAP.researchGrant).toEqual({ model: "researchGrant" });
    expect(AUTHOR_COUNT_FIELD.researchGrant).toBe("researchGrantCount");
    expect(MODEL_MAP.journalReview).toEqual({ model: "journalReview" });
    expect(AUTHOR_COUNT_FIELD.journalReview).toBe("journalReviewCount");
    expect(MODEL_MAP.journalReviewComment).toBeUndefined();
    expect(COMMENT_MODEL_MAP.journalReviewComment).toEqual({
      model: "journalReviewComment",
    });
    expect(COMMENT_TOP_LEVEL.journalReviewComment).toEqual({
      model: "journalReview",
      fk: "journalReviewId",
    });
  });
});
