/**
 * @vitest-environment jsdom
 *
 * Feed cards wrap their body in a card-wide `<Link>`, so a mention rendered
 * inside the body used to navigate to the post instead of the scholar. The
 * mention click must navigate explicitly and stop the outer card handler.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";

import { RichContent } from "@/components/content/RichContent";

const { push } = vi.hoisted(() => ({ push: vi.fn() }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
}));

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  push.mockReset();
});

describe("RichContent mentions", () => {
  it("links a known handle to the scholar profile", async () => {
    await act(async () => {
      root.render(
        <RichContent
          content="<p>thanks @scholar_one</p>"
          mentions={[{ id: "user_1", handle: "scholar_one" }]}
        />,
      );
    });

    const link = container.querySelector<HTMLAnchorElement>(
      "a[data-mention-link]",
    );
    expect(link).not.toBeNull();
    expect(link?.getAttribute("href")).toBe("/scholars/user_1");
  });

  it("renders a bare URL as a clickable link", async () => {
    await act(async () => {
      root.render(
        <RichContent content="<p>see https://example.com/paper</p>" />,
      );
    });

    const link = container.querySelector<HTMLAnchorElement>(
      'a[href="https://example.com/paper"]',
    );
    expect(link).not.toBeNull();
    expect(link?.textContent).toBe("https://example.com/paper");
  });

  it("navigates to the scholar and stops the card-wide click handler", async () => {
    const outerClick = vi.fn();

    await act(async () => {
      root.render(
        <div onClick={outerClick}>
          <RichContent
            content="<p>thanks @scholar_one</p>"
            mentions={[{ id: "user_1", handle: "scholar_one" }]}
          />
        </div>,
      );
    });

    const link = container.querySelector<HTMLAnchorElement>(
      "a[data-mention-link]",
    );
    expect(link).not.toBeNull();

    await act(async () => {
      link?.dispatchEvent(
        new MouseEvent("click", { bubbles: true, cancelable: true }),
      );
    });

    expect(push).toHaveBeenCalledWith("/scholars/user_1");
    expect(outerClick).not.toHaveBeenCalled();
  });
});
