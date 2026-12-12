import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  isUserAdmin: vi.fn(),
  roleFindMany: vi.fn(),
  taskFindMany: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({
  isUserAdmin: mocks.isUserAdmin,
}));

vi.mock("@/lib/db", () => ({
  default: {
    editorialRole: { findMany: mocks.roleFindMany },
    reviewTask: { findMany: mocks.taskFindMany },
  },
}));

import {
  canReadManuscriptFile,
  canViewManuscriptAuthors,
  getManuscriptPermissions,
} from "@/lib/publishing/access";

const MANUSCRIPT = {
  id: "ms-1",
  venueId: "venue-1",
  authorId: "author-1",
  round: 0,
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.isUserAdmin.mockResolvedValue(false);
  mocks.roleFindMany.mockResolvedValue([]);
  mocks.taskFindMany.mockResolvedValue([]);
});

describe("getManuscriptPermissions, canReadManuscriptFile, and canViewManuscriptAuthors", () => {
  it("allows an accepted, non-conflicted reviewer to read the PDF", async () => {
    mocks.taskFindMany.mockResolvedValue([
      {
        id: "task-1",
        round: 0,
        isCompleted: false,
        conflictDeclaredAt: null,
        invitationStatus: "ACCEPTED",
      },
    ]);

    const permissions = await getManuscriptPermissions("reviewer-1", MANUSCRIPT);

    expect(permissions.isReviewer).toBe(true);
    expect(permissions.reviewConflicted).toBe(false);
    expect(permissions.reviewInvitationStatus).toBe("ACCEPTED");
    expect(canReadManuscriptFile(permissions)).toBe(true);
  });

  it("keeps prior-round accepted reviewers accessible when a revision advances the round", async () => {
    mocks.taskFindMany.mockResolvedValue([
      {
        id: "task-r0",
        round: 0,
        isCompleted: true,
        conflictDeclaredAt: null,
        invitationStatus: "ACCEPTED",
      },
    ]);

    const permissions = await getManuscriptPermissions("reviewer-1", {
      ...MANUSCRIPT,
      round: 1,
    });

    expect(permissions.isReviewer).toBe(true);
    expect(permissions.reviewTaskId).toBeNull();
    expect(permissions.reviewConflicted).toBe(false);
    expect(permissions.reviewInvitationStatus).toBe("ACCEPTED");
    expect(canReadManuscriptFile(permissions)).toBe(true);
  });

  it("withholds the PDF until the invited reviewer accepts or after they decline", async () => {
    mocks.taskFindMany.mockResolvedValue([
      {
        id: "task-1",
        round: 0,
        isCompleted: false,
        conflictDeclaredAt: null,
        invitationStatus: "INVITED",
      },
    ]);
    const invitedPerms = await getManuscriptPermissions("reviewer-1", MANUSCRIPT);
    expect(canReadManuscriptFile(invitedPerms)).toBe(false);
    expect(canViewManuscriptAuthors("SINGLE_BLIND", invitedPerms)).toBe(false);

    mocks.taskFindMany.mockResolvedValue([
      {
        id: "task-1",
        round: 0,
        isCompleted: false,
        conflictDeclaredAt: null,
        invitationStatus: "DECLINED",
      },
    ]);
    const declinedPerms = await getManuscriptPermissions("reviewer-1", MANUSCRIPT);
    expect(canReadManuscriptFile(declinedPerms)).toBe(false);
    expect(canViewManuscriptAuthors("SINGLE_BLIND", declinedPerms)).toBe(false);
  });

  it("blocks file reads for a reviewer who declared a conflict", async () => {
    mocks.taskFindMany.mockResolvedValue([
      {
        id: "task-1",
        round: 0,
        isCompleted: false,
        conflictDeclaredAt: new Date("2026-12-10T10:00:00Z"),
        invitationStatus: "ACCEPTED",
      },
    ]);

    const permissions = await getManuscriptPermissions("reviewer-1", MANUSCRIPT);

    expect(permissions.reviewConflicted).toBe(true);
    expect(canReadManuscriptFile(permissions)).toBe(false);
  });

  it("enforces double-blind anonymity even after reviewer acceptance, while single-blind reveals authors on acceptance", async () => {
    mocks.taskFindMany.mockResolvedValue([
      {
        id: "task-1",
        round: 0,
        isCompleted: false,
        conflictDeclaredAt: null,
        invitationStatus: "ACCEPTED",
      },
    ]);
    const acceptedPerms = await getManuscriptPermissions("reviewer-1", MANUSCRIPT);

    expect(canViewManuscriptAuthors("DOUBLE_BLIND", acceptedPerms)).toBe(false);
    expect(canViewManuscriptAuthors("SINGLE_BLIND", acceptedPerms)).toBe(true);
    expect(canViewManuscriptAuthors("OPEN", acceptedPerms)).toBe(true);
  });

  it("still permits the author and editors to read the PDF and authors", async () => {
    const authorPerms = await getManuscriptPermissions("author-1", MANUSCRIPT);
    expect(canReadManuscriptFile(authorPerms)).toBe(true);
    expect(canViewManuscriptAuthors("DOUBLE_BLIND", authorPerms)).toBe(true);

    mocks.roleFindMany.mockResolvedValue([{ roleTitle: "ASSOC_EDITOR" }]);
    const editorPerms = await getManuscriptPermissions("editor-1", MANUSCRIPT);
    expect(canReadManuscriptFile(editorPerms)).toBe(true);
    expect(canViewManuscriptAuthors("DOUBLE_BLIND", editorPerms)).toBe(true);
  });
});
