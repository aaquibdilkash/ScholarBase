/**
 * Journal cards used to render every metric as its own coloured pill. Keep the
 * chip count low: only indexing status stays a chip, the rest is readable text.
 */
import { describe, expect, it, vi } from "vitest";
import { renderToString } from "react-dom/server";

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    prefetch: _prefetch,
    ...props
  }: {
    href: string;
    children: React.ReactNode;
    prefetch?: boolean;
  }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

vi.mock("@tanstack/react-query", () => ({
  useQueryClient: () => ({}),
}));

vi.mock("@/app/actions/journals", () => ({ deleteJournal: vi.fn() }));
vi.mock("@/components/ui/Toast", () => ({
  useToast: () => ({ toast: vi.fn() }),
}));
vi.mock("@/components/interactions/VoteButton", () => ({
  VoteButton: () => <span data-testid="vote" />,
}));
vi.mock("@/components/interactions/BookmarkButton", () => ({
  BookmarkButton: () => <span data-testid="bookmark" />,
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
vi.mock("@/components/ui/SafeExternalLink", () => ({
  SafeExternalLink: ({ children }: { children: React.ReactNode }) => (
    <a>{children}</a>
  ),
}));
vi.mock("@/components/content/RichContent", () => ({
  RichContent: ({ content }: { content?: string | null }) => <div>{content}</div>,
}));
vi.mock("@/components/ui/StarRating", () => ({ StarRating: () => null }));

import { JournalCard } from "@/components/journals/JournalCard";
import type { JournalWithAuthor } from "@/types/cards";

const journal = {
  id: "journal-1",
  title: "Value in Health",
  about: "Health economics research.",
  publisher: "Elsevier BV",
  subjectArea: "Economics, Econometrics and Finance",
  issn: "1098-3015",
  printIssn: "1098-3015",
  electronicIssn: "1524-4733",
  openAlexDoajListed: true,
  scopusIndexStatus: "VERIFIED",
  scopusQuartile: "Q1",
  jcrImpactFactor: 6.2,
  jcrYear: 2026,
  jcrQuartile: "Q1",
  abdcRanking: "A",
  abdcYear: 2025,
  sjrQuartile: "Q1",
  sjrScore: 1.626,
  sjrYear: 2025,
  citeScore: 5.1,
  wosIndex: "SCIE",
  wosQuartile: "Q1",
  authorId: "user-1",
  author: {
    id: "user-1",
    name: "ScholarBase",
    handle: "scholarbase",
    avatarUrl: null,
    followers: [],
  },
  isAnonymous: false,
  votes: [],
  bookmarks: [],
  reviewCount: 0,
  ratingSum: 0,
  totalVotes: 0,
  totalBookmarks: 0,
  totalComments: 0,
  createdAt: new Date("2026-12-05T00:00:00Z"),
  editedAt: null,
  isFrozen: false,
  hasActiveAppeal: false,
  website: null,
} as unknown as JournalWithAuthor;

describe("JournalCard metadata", () => {
  it("keeps a small set of high-signal chips and writes the rest as text", () => {
    const html = renderToString(
      <JournalCard journal={journal} currentUserId="user-1" matchRank={1} />,
    );

    // Publisher, DOAJ, Scopus, JCR quartile, ABDC: five chips, not eleven.
    expect((html.match(/rounded-full/g) ?? []).length).toBe(5);

    const text = html.replace(/<!-- -->/g, "");
    expect(text).toContain("Economics, Econometrics and Finance");
    expect(text).toContain(
      "ISSN-L 1098-3015 · Print ISSN 1098-3015 · e-ISSN 1524-4733",
    );
    expect(text).toContain("JCR IF 6.2 (2026)");
    expect(text).toContain("JCR Q1 (2026)");
    expect(text).toContain("ABDC A (2025)");
    expect(text).toContain("SJR 1.626 (2025)");
    // Chips lead the metadata block, before the title and written facts.
    expect(text.indexOf("Scopus indexed")).toBeLessThan(
      text.indexOf("Value in Health"),
    );
    expect(text.indexOf("Scopus indexed")).toBeLessThan(
      text.indexOf("ISSN-L"),
    );
    expect(text.indexOf("Scopus indexed")).toBeLessThan(
      text.indexOf("JCR IF"),
    );
  });
});
