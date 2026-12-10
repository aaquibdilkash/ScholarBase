/**
 * Post-type-aware exam writes.
 *
 * `postType` governs the lifecycle stage, deadline requirements, activity
 * copy, and follower notifications. These tests pin those rules so the form
 * and Server Actions stay aligned.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { fakeDb, resetFakeDb } from "../fake-prisma";

import { createExam, deleteExam, updateExam } from "@/app/actions/exams";
import { notifyFollowersOfActivity } from "@/lib/notifications";

vi.mock("@/lib/db", async () => {
  const { fakeDb } = await import("../fake-prisma/instance");
  return { default: fakeDb.client };
});

const AUTHOR = "u-author";
let mockCurrentUser: { id: string } | null = { id: AUTHOR };

vi.mock("@/lib/auth", () => ({
  getCurrentUser: vi.fn(async () => mockCurrentUser),
  requireCurrentUser: vi.fn(async () => {
    if (!mockCurrentUser) throw new Error("Not logged in");
    return mockCurrentUser;
  }),
  getActiveUser: vi.fn(async () => {
    if (!mockCurrentUser) throw new Error("Not logged in");
    return { user: mockCurrentUser, frozen: false, message: "" };
  }),
  isAuthorizedOrAdmin: vi.fn(async () => true),
  resolvePostDeletePermission: vi.fn(async () => "AUTHOR"),
}));

vi.mock("@/lib/tri-split/modules/registry", () => ({
  revalidateContent: vi.fn(),
  loadContentPage: vi.fn(async () => []),
}));

vi.mock("@/lib/tri-split/modules/profile-tab", () => ({
  revalidateBookmarkersForDeletedContent: vi.fn(async () => {}),
}));

vi.mock("@/lib/rate-limit", () => ({
  enforceRateLimit: vi.fn(async () => ({ allowed: true })),
}));

vi.mock("@/lib/notifications", async (importOriginal) => {
  const actual = (await importOriginal()) as Record<string, unknown>;
  return {
    ...actual,
    notifyFollowersOfActivity: vi.fn(async () => {}),
    deleteAllNotificationsForContent: vi.fn(async () => {}),
  };
});

const form = (fields: Record<string, string>) => {
  const fd = new FormData();
  for (const [key, value] of Object.entries(fields)) fd.append(key, value);
  return fd;
};

const baseFields = {
  title: "UGC NET June 2026",
  description: "<p>Details</p>",
};

beforeEach(() => {
  resetFakeDb();
  mockCurrentUser = { id: AUTHOR };
  fakeDb.seed("user", [
    {
      id: AUTHOR,
      reputation: 0,
      examCount: 0,
      name: "Author",
      handle: "author",
    },
  ]);
});

describe("createExam postType & deadline resolution", () => {
  it("stores every lifecycle postType and records EXAM activity", async () => {
    const response = await createExam(
      form({ ...baseFields, postType: "ADMIT_CARD" }),
    );

    expect(response.success).toBe(true);
    const row = fakeDb.rows("exam")[0];
    expect(row.postType).toBe("ADMIT_CARD");
    expect(row.deadline).toBeNull();
    expect(fakeDb.rows("user")[0].examCount).toBe(1);
    expect(fakeDb.rows("userActivity")[0]).toMatchObject({
      moduleType: "EXAM",
      entityTitle: "UGC NET June 2026|||ADMIT_CARD",
    });
  });

  it("defaults an omitted postType to RESULT_NOTIFICATION", async () => {
    const response = await createExam(form(baseFields));

    expect(response.success).toBe(true);
    expect(fakeDb.rows("exam")[0].postType).toBe("RESULT_NOTIFICATION");
  });

  it("rejects an unknown postType", async () => {
    const response = await createExam(
      form({ ...baseFields, postType: "ANNOUNCEMENT" }),
    );

    expect(response).toMatchObject({
      success: false,
      message: "Choose a valid post type.",
    });
    expect(fakeDb.rows("exam")).toHaveLength(0);
  });

  it("requires a deadline for EXAM_NOTIFICATION", async () => {
    const response = await createExam(
      form({ ...baseFields, postType: "EXAM_NOTIFICATION" }),
    );

    expect(response).toMatchObject({
      success: false,
      message: "Last Date to Apply is required for an exam notification.",
    });
    expect(fakeDb.rows("exam")).toHaveLength(0);
  });

  it("stores optional deadlines for stages like ANSWER_KEY and announces them", async () => {
    vi.mocked(notifyFollowersOfActivity).mockClear();

    const response = await createExam(
      form({
        ...baseFields,
        postType: "ANSWER_KEY",
        category: "NET",
        conductingBody: "NTA",
        deadline: "2026-12-20",
      }),
    );

    expect(response.success).toBe(true);
    const row = fakeDb.rows("exam")[0];
    expect(row.deadline).toBeInstanceOf(Date);
    expect((row.deadline as Date).toISOString().slice(0, 10)).toBe("2026-12-20");

    expect(notifyFollowersOfActivity).toHaveBeenCalledWith(
      expect.objectContaining({
        targetType: "Exam",
        title: expect.stringContaining("posted a new answer key notice"),
        body: expect.stringMatching(
          /^UGC NET June 2026 \(NET\) - NTA - Challenge by [A-Z][a-z]{2} \d{1,2}, 2026$/,
        ),
      }),
    );
  });

  it("stores no deadline for RESULT_NOTIFICATION, CUTOFF, or CITY_INTIMATION", async () => {
    for (const postType of [
      "RESULT_NOTIFICATION",
      "CUTOFF",
      "CITY_INTIMATION",
    ]) {
      resetFakeDb();
      fakeDb.seed("user", [
        { id: AUTHOR, reputation: 0, examCount: 0, name: "Author", handle: "author" },
      ]);
      const response = await createExam(
        form({ ...baseFields, postType, deadline: "2026-12-20" }),
      );
      expect(response.success).toBe(true);
      expect(fakeDb.rows("exam")[0].deadline).toBeNull();
    }
  });
});

describe("updateExam and deleteExam", () => {
  it("preserves the stored postType when omitted and clears deadline when switching to CUTOFF", async () => {
    fakeDb.seed("exam", [
      {
        id: "e-1",
        authorId: AUTHOR,
        postType: "EXAM_NOTIFICATION",
        deadline: new Date("2026-12-20T00:00:00.000Z"),
        totalVotes: 0,
        totalComments: 0,
        isDeleted: false,
      },
    ]);

    const keepType = await updateExam(
      form({ ...baseFields, deadline: "2026-12-22" }),
      "e-1",
    );
    expect(keepType.success).toBe(true);
    expect(fakeDb.rows("exam")[0].postType).toBe("EXAM_NOTIFICATION");

    const switchToCutoff = await updateExam(
      form({ ...baseFields, postType: "CUTOFF" }),
      "e-1",
    );
    expect(switchToCutoff.success).toBe(true);
    expect(fakeDb.rows("exam")[0].postType).toBe("CUTOFF");
    expect(fakeDb.rows("exam")[0].deadline).toBeNull();
  });

  it("decrements examCount on soft delete", async () => {
    resetFakeDb();
    fakeDb.seed("user", [
      { id: AUTHOR, reputation: 5, examCount: 1, name: "Author", handle: "author" },
    ]);
    fakeDb.seed("exam", [
      {
        id: "e-1",
        authorId: AUTHOR,
        postType: "ADMIT_CARD",
        totalVotes: 2,
        totalComments: 0,
        isDeleted: false,
      },
    ]);

    const res = await deleteExam("e-1");
    expect(res.success).toBe(true);
    expect(fakeDb.rows("exam")[0].isDeleted).toBe(true);
    expect(fakeDb.rows("user")[0].examCount).toBe(0);
    expect(fakeDb.rows("user")[0].reputation).toBe(3);
  });
});
