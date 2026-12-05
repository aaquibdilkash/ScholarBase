/**
 * @vitest-environment jsdom
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";

import { JournalFinder } from "@/components/journals/JournalFinder";

const DRAFT_KEY = "journal-finder-abstract-v1";

describe("Journal Finder abstract draft", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    (
      globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }
    ).IS_REACT_ACT_ENVIRONMENT = true;
    localStorage.clear();
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    localStorage.clear();
  });

  const renderFinder = async () => {
    await act(async () => {
      root.render(<JournalFinder />);
    });
  };

  it("saves the abstract locally and restores it after remount", async () => {
    await renderFinder();
    const textarea = container.querySelector<HTMLTextAreaElement>(
      "#journal-finder-abstract",
    );
    expect(textarea).toBeTruthy();

    const draft =
      "A research abstract that should stay available after refreshing the finder.";
    const setValue = Object.getOwnPropertyDescriptor(
      HTMLTextAreaElement.prototype,
      "value",
    )!.set!;
    await act(async () => {
      setValue.call(textarea!, draft);
      textarea!.dispatchEvent(new Event("input", { bubbles: true }));
    });

    expect(localStorage.getItem(DRAFT_KEY)).toContain(draft);

    act(() => root.unmount());
    root = createRoot(container);
    await renderFinder();

    expect(
      container.querySelector<HTMLTextAreaElement>(
        "#journal-finder-abstract",
      )?.value,
    ).toBe(draft);
    expect(container.textContent).toContain("Draft saved in this browser until cleared.");

    const clearButton = Array.from(container.querySelectorAll("button")).find(
      (button) => button.textContent?.trim() === "Clear draft",
    );
    expect(clearButton).toBeTruthy();
    await act(async () => clearButton?.click());
    expect(localStorage.getItem(DRAFT_KEY)).toBeNull();
    expect(
      container.querySelector<HTMLTextAreaElement>(
        "#journal-finder-abstract",
      )?.value,
    ).toBe("");
  });
});
