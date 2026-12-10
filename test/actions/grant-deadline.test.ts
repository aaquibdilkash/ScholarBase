/**
 * Research grant deadline, deadline note, and eligibility.
 *
 * The grant form collects a last date, an optional free-text note for vague
 * deadlines, and eligibility. A form can be bypassed, so the server must parse
 * the date, store empty values as NULL, and enforce the declared bounds.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { fakeDb, resetFakeDb } from "../fake-prisma";
import { createResearchGrant } from "@/app/actions/grants";

vi.mock("@/lib/db", async () => {
  const { fakeDb } = await import("../fake-prisma/instance");
  return { default: fakeDb.client };
});

const AUTHOR = "u-author";
let mockCurrentUser: { id: string } | null = null;

vi.mock("@/lib/auth", () => ({
  getActiveUser: vi.fn(async () => {
    if (!mockCurrentUser) throw new Error("Not logged in");
    return { frozen: false, user: mockCurrentUser, message: "" };
  }),
  requireCurrentUser: vi.fn(async () => {
    if (!mockCurrentUser) throw new Error("Not logged in");
    return mockCurrentUser;
  }),
  isAuthorizedOrAdmin: vi.fn(
    async (ownerId: string, userId: string) => ownerId === userId,
  ),
}));

vi.mock("@/lib/rate-limit", () => ({
  enforceRateLimit: vi.fn(async () => ({ allowed: true })),
  checkRateLimit: vi.fn(async () => ({
    allowed: true,
    limited: false,
    degraded: false,
  })),
}));

vi.mock("@/lib/tri-split/modules/registry", () => ({
  revalidateContent: vi.fn(),
  loadContentPage: vi.fn(async () => []),
}));

vi.mock("@/lib/tri-split/modules/profile-tab", () => ({
  revalidateBookmarkersForDeletedContent: vi.fn(),
}));

vi.mock("@/lib/notifications", () => ({
  notifyFollowersOfActivity: vi.fn(async () => {}),
  deleteAllNotificationsForContent: vi.fn(async () => {}),
}));

const formOf = (fields: Record<string, string>) => {
  const fd = new FormData();
  for (const [key, value] of Object.entries(fields)) fd.append(key, value);
  return fd;
};

const baseFields = (overrides: Record<string, string> = {}) => ({
  title: "Early Career Research Grant",
  amount: "USD 25,000",
  description: "<p>Apply through the portal.</p>",
  applyLink: "https://example.org/apply",
  infoLink: "https://example.org/info",
  ...overrides,
});

describe("research grant deadline and eligibility", () => {
  beforeEach(() => {
    resetFakeDb();
    mockCurrentUser = { id: AUTHOR };
    fakeDb.seed("user", [
      {
        id: AUTHOR,
        isDeleted: false,
        name: "Author",
        handle: "author",
        reputation: 0,
      },
    ]);
  });

  it("stores the parsed last date, note, and eligibility", async () => {
    const result = await createResearchGrant(
      formOf(
        baseFields({
          deadline: "2030-01-15",
          deadlineLabel: "Rolling",
          eligibility: "  PhD holders  ",
        }),
      ),
    );

    expect(result.success).toBe(true);
    const [row] = fakeDb.rows("researchGrant");
    expect(row.deadline).toEqual(new Date("2030-01-15"));
    expect(row.deadlineLabel).toBe("Rolling");
    expect(row.eligibility).toBe("PhD holders");
  });

  it("stores an omitted last date as null", async () => {
    await createResearchGrant(formOf(baseFields({ deadline: "" })));

    const [row] = fakeDb.rows("researchGrant");
    expect(row.deadline).toBeNull();
    expect(row.deadlineLabel).toBeNull();
    expect(row.eligibility).toBeNull();
  });

  it("rejects a malformed last date without writing", async () => {
    const result = await createResearchGrant(
      formOf(baseFields({ deadline: "not-a-date" })),
    );

    expect(result.success).toBe(false);
    expect(fakeDb.rows("researchGrant")).toHaveLength(0);
  });

  it("rejects eligibility past the declared limit", async () => {
    const result = await createResearchGrant(
      formOf(baseFields({ eligibility: "x".repeat(513) })),
    );

    expect(result.success).toBe(false);
    expect(fakeDb.rows("researchGrant")).toHaveLength(0);
  });
});
