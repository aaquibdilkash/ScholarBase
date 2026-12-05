import { describe, expect, it } from "vitest";

import {
  clampJournalAboutLimit,
  parseGroundedJournalAbout,
} from "@/lib/openalex/generate-journal-about";

describe("Gemini journal About summaries", () => {
  it("clamps request batches", () => {
    expect(clampJournalAboutLimit(undefined)).toBe(5);
    expect(clampJournalAboutLimit(1.9)).toBe(1);
    expect(clampJournalAboutLimit(50)).toBe(10);
  });

  it("accepts only a summary whose source is cited in grounding metadata", () => {
    const sourceUrl = "https://journal.example/about";
    const grounded = parseGroundedJournalAbout({
      candidates: [
        {
          content: {
            parts: [
              {
                text: JSON.stringify({
                  about: "The journal publishes research in public health.",
                  sourceUrl,
                }),
              },
            ],
          },
          groundingMetadata: {
            groundingChunks: [{ web: { uri: sourceUrl, title: "Journal scope" } }],
          },
        },
      ],
    });

    expect(grounded).toEqual({
      about: "The journal publishes research in public health.",
      sourceUrl: "https://journal.example/about",
    });
    expect(
      parseGroundedJournalAbout({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    about: "A summary without a matching citation.",
                    sourceUrl,
                  }),
                },
              ],
            },
            groundingMetadata: { groundingChunks: [] },
          },
        ],
      }),
    ).toBeNull();
  });

  it("rejects malformed, oversized, and non-HTTPS summaries", () => {
    expect(parseGroundedJournalAbout({ candidates: [] })).toBeNull();
    expect(
      parseGroundedJournalAbout({
        candidates: [{ content: { parts: [{ text: "not JSON" }] } }],
      }),
    ).toBeNull();

    const responseFor = (about: string, sourceUrl: string) => ({
      candidates: [
        {
          content: {
            parts: [{ text: JSON.stringify({ about, sourceUrl }) }],
          },
          groundingMetadata: {
            groundingChunks: [{ web: { uri: sourceUrl } }],
          },
        },
      ],
    });
    expect(
      parseGroundedJournalAbout(responseFor("scope", "http://journal.example")),
    ).toBeNull();
    expect(
      parseGroundedJournalAbout(
        responseFor("x".repeat(2049), "https://journal.example/about"),
      ),
    ).toBeNull();
  });
});
