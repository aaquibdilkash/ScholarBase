import { describe, expect, it } from "vitest";

import {
  clampJournalAboutLimit,
  fetchGroundedJournalAbout,
  parseGroundedJournalAbout,
} from "@/lib/openalex/generate-journal-about";

describe("Gemini journal About summaries", () => {
  it("clamps request batches", () => {
    expect(clampJournalAboutLimit(undefined)).toBe(1);
    expect(clampJournalAboutLimit(1.9)).toBe(1);
    expect(clampJournalAboutLimit(50)).toBe(2);
  });

  it("uses the current Gemini model with Google Search grounding", async () => {
    let requestUrl = "";
    let requestBody: Record<string, unknown> | undefined;
    const fetcher: typeof fetch = async (input, init) => {
      requestUrl = String(input);
      requestBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      about: "The journal publishes virology research.",
                      sourceUrl: "https://journal.example/about",
                    }),
                  },
                ],
              },
              groundingMetadata: {
                groundingChunks: [
                  { web: { uri: "https://journal.example/about" } },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    };

    await fetchGroundedJournalAbout(
      {
        id: "journal-1",
        title: "Journal of Virology",
        issn: "0022-538X",
        publisher: "Publisher",
        website: "https://journal.example",
        subjectArea: "Virology",
        openAlexTopics: [],
        authorId: "catalog",
      },
      "test-api-key",
      fetcher,
    );

    expect(requestUrl).toContain(
      "/v1beta/models/gemini-3.5-flash-lite:generateContent",
    );
    expect(requestBody?.tools).toEqual([{ google_search: {} }]);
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
