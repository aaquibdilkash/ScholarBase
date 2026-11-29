import { describe, expect, it } from "vitest";
import { normalizeRewriteOutput } from "@/lib/shield/rewrite-output";

describe("normalizeRewriteOutput", () => {
  it("removes provider markdown decorations without changing academic text", () => {
    expect(
      normalizeRewriteOutput("**6. Relevance**\n\nThe __REF_0__ remains valid.")
    ).toBe("6. Relevance\n\nThe __REF_0__ remains valid.");
  });

  it("removes fenced-code wrappers from plain-text output", () => {
    expect(normalizeRewriteOutput("```text\nA rewritten sentence.\n```"))
      .toBe("A rewritten sentence.");
  });
});
