import { describe, expect, it } from "vitest";

import {
  clampJournalAboutLimit,
  fetchGroqSearchedJournalAbout,
  parseGroqSearchedJournalAbout,
} from "@/lib/openalex/generate-journal-about";

const journal = {
  id: "journal-1",
  title: "Journal of Virology",
  issn: "0022-538X",
  publisher: "Publisher",
  website: "https://journal.example",
  subjectArea: "Virology",
  openAlexTopics: [],
  authorId: "catalog",
};

const sourceUrl = "https://journal.example/about";

function groqResponse(about: string, citedUrl = sourceUrl) {
  return {
    choices: [
      {
        message: {
          content: `${JSON.stringify({ about, sourceUrl })}\n\nSource: ${citedUrl}`,
          executed_tools: [
            {
              type: "browser_search",
              search_results: {
                results: [{ url: citedUrl }],
              },
            },
          ],
        },
      },
    ],
  };
}

describe("Groq journal About summaries", () => {
  it("clamps request batches", () => {
    expect(clampJournalAboutLimit(undefined)).toBe(1);
    expect(clampJournalAboutLimit(1.9)).toBe(1);
    expect(clampJournalAboutLimit(50)).toBe(1);
  });

  it("uses Groq browser search with the journal search model", async () => {
    let requestUrl = "";
    let requestHeaders: HeadersInit | undefined;
    let requestBody: Record<string, unknown> | undefined;
    const fetcher: typeof fetch = async (input, init) => {
      requestUrl = String(input);
      requestHeaders = init?.headers;
      requestBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
      return new Response(
        JSON.stringify(groqResponse("The journal publishes virology research.")),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    };

    await fetchGroqSearchedJournalAbout(journal, "test-api-key", fetcher);

    expect(requestUrl).toBe(
      "https://api.groq.com/openai/v1/chat/completions",
    );
    expect(new Headers(requestHeaders).get("authorization")).toBe(
      "Bearer test-api-key",
    );
    expect(requestBody?.model).toBe("openai/gpt-oss-20b");
    expect(requestBody?.tools).toEqual([{ type: "browser_search" }]);
    expect(requestBody?.tool_choice).toBe("required");
    expect(requestBody?.max_completion_tokens).toBe(1024);
    expect(requestBody?.reasoning_effort).toBe("low");
  });

  it("accepts only a summary whose source URL is included in citations", () => {
    expect(
      parseGroqSearchedJournalAbout(
        groqResponse("The journal publishes research in public health."),
      ),
    ).toEqual({
      about: "The journal publishes research in public health.",
      sourceUrl,
    });
    expect(
      parseGroqSearchedJournalAbout(
        groqResponse(
          "A summary without a matching citation.",
          "https://other.example/about",
        ),
      ),
    ).toBeNull();
    expect(
      parseGroqSearchedJournalAbout({
        choices: [
          {
            message: {
              content: JSON.stringify({
                about: "A source URL inside JSON is not a citation.",
                sourceUrl,
              }),
              executed_tools: [
                {
                  type: "browser_search",
                  search_results: { results: [{ url: sourceUrl }] },
                },
              ],
            },
          },
        ],
      }),
    ).toBeNull();
    expect(
      parseGroqSearchedJournalAbout({
        choices: [
          {
            message: {
              content: `${JSON.stringify({
                about: "A cited page absent from the search results.",
                sourceUrl,
              })}\n\nSource: ${sourceUrl}`,
              executed_tools: [
                {
                  type: "browser_search",
                  search_results: {
                    results: [{ url: "https://another.example/scope" }],
                  },
                },
              ],
            },
          },
        ],
      }),
    ).toBeNull();
  });

  it("preserves safe rich-text formatting and removes unsafe markup", () => {
    const formattedAbout =
      "<p><strong>Aims.</strong> The journal advances virology.</p>" +
      "<ul><li>Host-virus interactions</li><li>Viral evolution</li></ul>" +
      "<script>alert('unsafe')</script>";

    expect(
      parseGroqSearchedJournalAbout(groqResponse(formattedAbout)),
    ).toEqual({
      about:
        "<p><strong>Aims.</strong> The journal advances virology.</p>" +
        "<ul><li>Host-virus interactions</li><li>Viral evolution</li></ul>",
      sourceUrl,
    });
  });

  it("rejects malformed, oversized, and non-HTTPS summaries", () => {
    expect(parseGroqSearchedJournalAbout({ choices: [] })).toBeNull();
    expect(
      parseGroqSearchedJournalAbout({
        choices: [{ message: { content: "not JSON" } }],
      }),
    ).toBeNull();
    expect(
      parseGroqSearchedJournalAbout(
        groqResponse("scope", "http://journal.example"),
      ),
    ).toBeNull();
    expect(
      parseGroqSearchedJournalAbout(
        groqResponse("x".repeat(2049)),
      ),
    ).toBeNull();
  });
});
