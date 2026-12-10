import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  checkRateLimit: vi.fn(),
  getUser: vi.fn(),
  findJournalsForAbstract: vi.fn(),
  JournalFinderEmbeddingError: class JournalFinderEmbeddingError extends Error {},
}));

vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: mocks.checkRateLimit,
}));

vi.mock("@/utils/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: mocks.getUser },
  }),
}));

vi.mock("@/lib/semantic/journal-finder", () => ({
  findJournalsForAbstract: mocks.findJournalsForAbstract,
  JournalFinderEmbeddingError: mocks.JournalFinderEmbeddingError,
}));

import { POST } from "@/app/api/journal-finder/find-by-abstract/route";
import { JournalFinderEmbeddingError } from "@/lib/semantic/journal-finder";

const ABSTRACT = `We investigate how graph neural networks can identify
structure in large scientific collaboration graphs and improve discovery. ${"Additional methods and results describe the study in detail. ".repeat(2)}`;

function makeRequest(body: unknown, headers: HeadersInit = {}) {
  return new NextRequest("https://scholarbase.app/api/journal-finder/find-by-abstract", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
}

describe("POST /api/journal-finder/find-by-abstract", () => {
  beforeEach(() => {
    mocks.checkRateLimit.mockReset();
    mocks.checkRateLimit.mockResolvedValue({
      allowed: true,
      limited: false,
      degraded: false,
    });
    mocks.getUser.mockReset().mockResolvedValue({
      data: { user: { id: "user-1" } },
      error: null,
    });
    mocks.findJournalsForAbstract.mockReset().mockResolvedValue([]);
  });

  it("returns 401 before matching when the caller is not signed in", async () => {
    mocks.getUser.mockResolvedValue({ data: { user: null }, error: null });

    const response = await POST(makeRequest({ abstract: ABSTRACT }));

    expect(response.status).toBe(401);
    expect(mocks.checkRateLimit).not.toHaveBeenCalled();
    expect(mocks.findJournalsForAbstract).not.toHaveBeenCalled();
  });

  it("validates the abstract, rate limits, and returns ranked results", async () => {
    const results = [
      { id: "journal-1", title: "Journal of Graphs", about: null },
    ];
    mocks.findJournalsForAbstract.mockResolvedValue(results);

    const response = await POST(makeRequest({ abstract: ABSTRACT }));

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ success: true, results });
    expect(mocks.checkRateLimit).toHaveBeenCalledWith(
      expect.objectContaining({
        namespace: "journal-finder",
        key: "user-1",
        limit: 20,
        window: "1 h",
        onDegraded: "closed",
      }),
    );
    expect(mocks.findJournalsForAbstract).toHaveBeenCalledWith(
      ABSTRACT.trim(),
      undefined,
    );
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("forwards filter values to the matcher for server-side validation", async () => {
    const response = await POST(
      makeRequest({ abstract: ABSTRACT, filters: { wos: ["INDEXED"] } }),
    );

    expect(response.status).toBe(200);
    expect(mocks.findJournalsForAbstract).toHaveBeenCalledWith(ABSTRACT.trim(), {
      wos: ["INDEXED"],
    });
  });

  it("rejects abstracts that are too short before rate limiting", async () => {
    const response = await POST(makeRequest({ abstract: "Too short." }));

    expect(response.status).toBe(400);
    expect(mocks.checkRateLimit).not.toHaveBeenCalled();
    expect(mocks.findJournalsForAbstract).not.toHaveBeenCalled();
  });

  it("returns a retryable response when rate-limit infrastructure is degraded", async () => {
    mocks.checkRateLimit.mockResolvedValue({
      allowed: false,
      limited: false,
      degraded: true,
    });

    const response = await POST(makeRequest({ abstract: ABSTRACT }));

    expect(response.status).toBe(503);
    expect(mocks.findJournalsForAbstract).not.toHaveBeenCalled();
  });

  it("returns a rate-limit response when the visitor is over quota", async () => {
    mocks.checkRateLimit.mockResolvedValue({
      allowed: false,
      limited: true,
      degraded: false,
    });

    const response = await POST(makeRequest({ abstract: ABSTRACT }));

    expect(response.status).toBe(429);
    expect(mocks.findJournalsForAbstract).not.toHaveBeenCalled();
  });

  it("returns a retryable unavailable response when the embedding model fails", async () => {
    mocks.findJournalsForAbstract.mockRejectedValue(
      new JournalFinderEmbeddingError("Model config unavailable"),
    );

    const response = await POST(makeRequest({ abstract: ABSTRACT }));

    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toMatchObject({
      success: false,
      error: expect.stringContaining("temporarily unavailable"),
    });
  });
});
