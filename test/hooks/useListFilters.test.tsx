/**
 * @vitest-environment jsdom
 *
 * `useListFilters` is the one place the Journal Finder page reads/writes
 * structured filters. Chips update immediately, the list fetch waits for the
 * debounce, and the URL mirrors the applied set with a shallow replaceState so
 * the view stays shareable without an RSC navigation.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";

import { useListFilters } from "@/hooks/useListFilters";
import { JOURNAL_FILTER_SPEC } from "@/lib/list-filters/journal";
import { serializeFilterValues } from "@/lib/list-filters/parse";
import type { FilterValues } from "@/lib/list-filters/types";

function Host({ initialValues }: { initialValues?: FilterValues }) {
  const { values, appliedValues, activeCount, toggle, clearAll, clearField } =
    useListFilters(JOURNAL_FILTER_SPEC, "/journal-finder", initialValues);

  return (
    <>
      <button id="wos-indexed" onClick={() => toggle("wos", "INDEXED")}>
        wos
      </button>
      <button id="abdc-a" onClick={() => toggle("abdc", "A")}>
        abdc a
      </button>
      <button id="abdc-a-star" onClick={() => toggle("abdc", "A_STAR")}>
        abdc a*
      </button>
      <button id="scopus-stale" onClick={() => toggle("scopus", "STALE")}>
        scopus formerly
      </button>
      <button id="scopus-verified" onClick={() => toggle("scopus", "VERIFIED")}>
        scopus indexed
      </button>
      <button id="clear-wos" onClick={() => clearField("wos")}>
        clear wos
      </button>
      <button id="clear-all" onClick={clearAll}>
        clear all
      </button>
      <span data-testid="state">
        {`${serializeFilterValues(values)}|${serializeFilterValues(appliedValues)}|${activeCount}`}
      </span>
    </>
  );
}

describe("useListFilters", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean })
      .IS_REACT_ACT_ENVIRONMENT = true;
    vi.useFakeTimers();
    window.history.replaceState({}, "", "/journal-finder?tab=latest");
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.useRealTimers();
    window.history.replaceState({}, "", "/");
  });

  const draw = (initialValues?: FilterValues) =>
    act(() => {
      root.render(<Host initialValues={initialValues} />);
    });

  const state = () =>
    container.querySelector('[data-testid="state"]')!.textContent;

  const click = (selector: string) =>
    act(() => {
      container
        .querySelector(selector)!
        .dispatchEvent(
          new MouseEvent("click", { bubbles: true, cancelable: true }),
        );
    });

  const waitDebounce = () =>
    act(async () => {
      await vi.advanceTimersByTimeAsync(250);
    });

  it("starts from the values the server rendered", () => {
    draw({ wos: ["INDEXED"] });

    expect(state()).toBe("wos:INDEXED|wos:INDEXED|1");
  });

  it("updates the chips immediately but the fetch values after the debounce", async () => {
    draw();
    click("#wos-indexed");

    expect(state()).toBe("wos:INDEXED||1");

    await act(async () => {
      await vi.advanceTimersByTimeAsync(249);
    });
    expect(state()).toBe("wos:INDEXED||1");

    await waitDebounce();
    expect(state()).toBe("wos:INDEXED|wos:INDEXED|1");
  });

  it("orders selections by the spec regardless of click order", async () => {
    draw();
    click("#abdc-a");
    click("#abdc-a-star");
    await waitDebounce();

    expect(state()).toBe("abdc:A_STAR,A|abdc:A_STAR,A|2");
  });

  it("toggling a selected option removes it", async () => {
    draw({ wos: ["INDEXED"] });
    click("#wos-indexed");
    await waitDebounce();

    expect(state()).toBe("||0");
  });

  it("allows both Scopus statuses together", async () => {
    draw();
    click("#scopus-verified");
    click("#scopus-stale");
    await waitDebounce();

    expect(state()).toBe("scopus:VERIFIED,STALE|scopus:VERIFIED,STALE|2");
  });

  it("clears one field or everything", async () => {
    draw({ wos: ["INDEXED"], abdc: ["A"] });

    click("#clear-wos");
    await waitDebounce();
    expect(state()).toBe("abdc:A|abdc:A|1");

    click("#clear-all");
    await waitDebounce();
    expect(state()).toBe("||0");
  });

  it("mirrors applied filters into the URL, preserving other params", async () => {
    draw();
    click("#abdc-a");
    await waitDebounce();

    expect(window.location.search).toBe("?tab=latest&abdc=A");
    expect(window.location.pathname).toBe("/journal-finder");
  });
});
