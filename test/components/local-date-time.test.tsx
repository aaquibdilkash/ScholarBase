/** @vitest-environment jsdom */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { LocalDateTime } from "@/components/ui/LocalDateTime";

describe("LocalDateTime", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it("shows browser-local time without duplicating UTC text, keeping UTC on time title", async () => {
    const date = "2026-12-22T13:37:00.000Z";
    const local = new Intl.DateTimeFormat(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(date));

    await act(async () => {
      root.render(<LocalDateTime date={date} />);
    });

    const timeEl = container.querySelector("time");
    expect(timeEl?.textContent).toBe(local);
    expect(timeEl?.getAttribute("title")).toBe("Dec 22, 2026, 13:37 UTC");
    expect(container.textContent).not.toContain("(Dec 22, 2026, 13:37 UTC)");
  });
});
