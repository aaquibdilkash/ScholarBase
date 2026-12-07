/**
 * Journal detail pages are the only module big enough to overflow the 50k
 * sitemap ceiling, so they are sharded by `generateSitemaps`.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  count: vi.fn(),
  findMany: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  default: { journal: { count: mocks.count, findMany: mocks.findMany } },
}));

vi.mock("next/cache", () => ({
  unstable_cache: (fn: unknown) => fn,
}));

import sitemap, { generateSitemaps } from "@/app/journal-finder/sitemap";
import { SITE_URL } from "@/constants/seo";
import { SITEMAP_MAX_URLS } from "@/lib/sitemap";

describe("journal sitemap shards", () => {
  beforeEach(() => {
    mocks.count.mockReset();
    mocks.findMany.mockReset();
  });

  it("splits 180k journals into four sitemaps", async () => {
    mocks.count.mockResolvedValue(180_000);

    await expect(generateSitemaps()).resolves.toEqual([
      { id: 0 },
      { id: 1 },
      { id: 2 },
      { id: 3 },
    ]);
  });

  it("reads only the requested shard", async () => {
    const createdAt = new Date("2026-01-01T00:00:00.000Z");
    mocks.findMany.mockResolvedValue([
      { id: "journal-1", createdAt, editedAt: null },
    ]);

    await expect(sitemap({ id: Promise.resolve("1") })).resolves.toEqual([
      {
        url: `${SITE_URL}/journal-finder/journal-1`,
        lastModified: createdAt,
      },
    ]);
    expect(mocks.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        skip: SITEMAP_MAX_URLS,
        take: SITEMAP_MAX_URLS,
        orderBy: { id: "asc" },
      }),
    );
  });
});
