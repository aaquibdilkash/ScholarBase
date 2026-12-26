/**
 * @vitest-environment jsdom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";

const getJournals = vi.hoisted(() => vi.fn(async () => []));
const getJournalCardsByIds = vi.hoisted(() =>
  vi.fn(async () => [] as { id: string; title: string }[]),
);

vi.mock("@tanstack/react-query", () => ({
  useIsFetching: () => 0,
  useQueryClient: () => ({}),
}));

vi.mock("@/app/actions/journals", () => ({
  getJournals,
  getJournalCardsByIds,
  getEvidencePapersByJournalIds: vi.fn(async () => ({})),
}));

vi.mock("@/hooks/useUser", () => ({
  useUser: () => ({ user: { id: "user-1" }, isLoading: false }),
}));

vi.mock("@/components/interactions/AuthModal", () => ({
  useAuthModal: () => ({ openAuthModal: vi.fn() }),
}));

vi.mock("@/components/ui/Toast", () => ({
  useToast: () => ({ toast: vi.fn() }),
}));

vi.mock("@/components/layout/CacheBackedList", () => ({
  CacheBackedList: ({
    queryKey,
  }: {
    queryKey: readonly unknown[];
  }) => <div data-testid="catalogue-list" data-query-key={JSON.stringify(queryKey)} />,
}));

vi.mock("@/components/journals/JournalCard", () => ({
  JournalCard: ({ journal }: { journal: { id: string; title: string } }) => (
    <div data-testid="journal-card">{journal.title}</div>
  ),
}));

import { JournalFinderResultsProvider } from "@/components/journals/JournalFinderResultsContext";
import { JournalsList } from "@/components/journals/JournalsList";

describe("Journal Finder unified filter bar", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    (
      globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }
    ).IS_REACT_ACT_ENVIRONMENT = true;
    localStorage.clear();
    getJournals.mockClear();
    getJournalCardsByIds.mockClear();
    window.history.replaceState(null, "", "/journal-finder");
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    localStorage.clear();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  const renderPage = async (totalJournalCount?: number) => {
    await act(async () => {
      root.render(
        <JournalFinderResultsProvider>
          <JournalsList
            journals={[]}
            totalJournalCount={totalJournalCount}
            currentUserId="user-1"
            initialQuery=""
            initialFilters={{}}
          />
        </JournalFinderResultsProvider>,
      );
    });
  };

  it("displays the estimated catalogue journal count when provided", async () => {
    await renderPage(185420);
    expect(container.textContent).toContain("~185,420 journals in catalogue");
  });

  it("switches from abstract match results to browse when typing a search query or changing sort", async () => {
    getJournalCardsByIds.mockResolvedValue([{ id: "journal-1", title: "Matched Journal" }]);
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          success: true,
          results: [{ id: "journal-1", similarity: 0.8 }],
        }),
      }),
    );

    await renderPage(100);
    const textarea = container.querySelector<HTMLTextAreaElement>(
      "#journal-finder-abstract",
    )!;
    const setTextareaValue = Object.getOwnPropertyDescriptor(
      HTMLTextAreaElement.prototype,
      "value",
    )!.set!;
    await act(async () => {
      setTextareaValue.call(textarea, "A sufficiently long abstract for matching.".repeat(4));
      textarea.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => {
      container
        .querySelector("form")!
        .dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(container.textContent).toContain("Best matches for your abstract");

    // Typing a query switches straight back to Browse.
    const searchInput = container.querySelector<HTMLInputElement>(
      'input[placeholder="Search by title or ISSN..."]',
    )!;
    const setInputValue = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    )!.set!;
    await act(async () => {
      setInputValue.call(searchInput, "finance");
      searchInput.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(container.textContent).not.toContain("Best matches for your abstract");
    expect(container.querySelector('[data-testid="catalogue-list"]')).toBeTruthy();
  });

  it("renders a single horizontally scrollable filter and sort bar inside the abstract card", async () => {
    await renderPage();

    const filterGroups = Array.from(
      container.querySelectorAll('[role="group"][aria-label="Filters"]'),
    );
    expect(filterGroups).toHaveLength(1);

    const [unifiedFilter] = filterGroups;
    const card = container.querySelector(".sb-card")!;
    const textarea = container.querySelector("#journal-finder-abstract")!;
    const searchInput = container.querySelector<HTMLInputElement>(
      'input[placeholder="Search by title or ISSN..."]',
    )!;
    const catalogueList = container.querySelector('[data-testid="catalogue-list"]')!;

    expect(card.contains(textarea)).toBe(true);
    expect(card.contains(searchInput)).toBe(true);
    expect(card.contains(unifiedFilter)).toBe(true);
    expect(unifiedFilter.className).toContain("sm:flex-nowrap");
    expect(
      searchInput.compareDocumentPosition(unifiedFilter) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      card.compareDocumentPosition(catalogueList) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(unifiedFilter.textContent).toContain("Sort");
  });

  it("updates the catalogue query key and URL from the unified filter bar", async () => {
    vi.useFakeTimers();
    await renderPage();

    const unifiedFilter = container.querySelector(
      '[role="group"][aria-label="Filters"]',
    )!;

    // Toggle "Scopus" -> "Indexed" in the unified filter bar.
    const scopusButton = Array.from(unifiedFilter.querySelectorAll("button")).find(
      (btn) => btn.textContent?.includes("Scopus"),
    )!;
    await act(async () => scopusButton.click());
    const indexedCheckbox = Array.from(
      unifiedFilter.querySelectorAll<HTMLInputElement>('input[type="checkbox"]'),
    ).find((input) => input.closest("label")?.textContent?.includes("Indexed"))!;
    await act(async () => indexedCheckbox.click());

    await act(async () => {
      vi.advanceTimersByTime(300);
    });

    expect(
      container.querySelector('[data-testid="catalogue-list"]')?.getAttribute(
        "data-query-key",
      ),
    ).toContain("scopus:VERIFIED");
    expect(window.location.search).toContain("scopus=VERIFIED");
  });
});
