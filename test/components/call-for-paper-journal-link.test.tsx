// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";

const mocks = vi.hoisted(() => ({ push: vi.fn() }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mocks.push }),
}));
vi.mock("@tanstack/react-query", () => ({ useQueryClient: () => ({}) }));
vi.mock("@/app/actions/call-for-papers", () => ({
  deleteCallForPaper: vi.fn(),
}));
vi.mock("@/components/ui/Toast", () => ({
  useToast: () => ({ toast: vi.fn() }),
}));
vi.mock("@/components/interactions/VoteButton", () => ({ VoteButton: () => null }));
vi.mock("@/components/interactions/BookmarkButton", () => ({
  BookmarkButton: () => null,
}));
vi.mock("@/components/cards/OwnerActionsDropdown", () => ({ default: () => null }));
vi.mock("@/components/cards/ReportMenu", () => ({ ReportMenu: () => null }));
vi.mock("@/components/cards/ListPageCardShell", () => ({
  default: ({
    children,
    bodyBottomContent,
  }: {
    children: React.ReactNode;
    bodyBottomContent?: React.ReactNode;
  }) => (
    <div>
      {children}
      {bodyBottomContent}
    </div>
  ),
}));
vi.mock("@/components/cards/CollapsibleMediaBody", () => ({
  CollapsibleMediaBody: ({
    header,
    text,
  }: {
    header?: React.ReactNode;
    text?: React.ReactNode;
  }) => (
    <div>
      {header}
      {text}
    </div>
  ),
}));
vi.mock("@/components/ui/SmartExternalLink", () => ({
  SmartExternalLink: () => null,
}));
vi.mock("@/components/ui/SafeExternalLink", () => ({
  SafeExternalLink: ({ children }: { children: React.ReactNode }) => (
    <span>{children}</span>
  ),
}));
vi.mock("@/components/content/RichContent", () => ({ RichContent: () => null }));
vi.mock("@/components/cards/CardChip", () => ({
  CardChip: ({ children }: { children: React.ReactNode }) => <span>{children}</span>,
}));

import { CallForPaperCard } from "@/components/call-for-papers/CallForPaperCard";
import type { CallForPaperWithAuthor } from "@/types/cards";

const callForPaper = {
  id: "cfp-1",
  title: "Special issue on health economics",
  description: "Submit your work.",
  createdAt: new Date("2026-12-05T00:00:00Z"),
  editedAt: null,
  eventDate: new Date("2027-01-10T00:00:00Z"),
  deadline: new Date("2027-01-01T00:00:00Z"),
  location: null,
  publisher: null,
  journalId: "journal-1",
  journal: { id: "journal-1", title: "Value in Health" },
  authorId: "user-1",
  author: {
    id: "user-1",
    name: "ScholarBase",
    handle: "scholarbase",
    avatarUrl: null,
    followers: [],
  },
  notificationLink: null,
  applyLink: null,
  category: "CONFERENCE",
  imageUrl: null,
  votes: [],
  bookmarks: [],
  totalVotes: 0,
  totalBookmarks: 0,
  totalComments: 0,
  isFrozen: false,
  hasActiveAppeal: false,
} as unknown as CallForPaperWithAuthor;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  mocks.push.mockReset();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

describe("CallForPaperCard journal link", () => {
  it("opens the journal instead of the call-for-papers detail page", async () => {
    const outerClick = vi.fn();

    await act(async () => {
      root.render(
        <div onClick={outerClick}>
          <CallForPaperCard callForPaper={callForPaper} currentUserId="user-1" />
        </div>,
      );
    });

    const journalLink = container.querySelector<HTMLElement>(
      '[role="link"]',
    );
    expect(journalLink?.textContent).toBe("Value in Health");

    await act(async () => {
      journalLink?.dispatchEvent(
        new MouseEvent("click", { bubbles: true, cancelable: true }),
      );
    });

    expect(mocks.push).toHaveBeenCalledWith("/journal-finder/journal-1");
    expect(outerClick).not.toHaveBeenCalled();
  });
});
