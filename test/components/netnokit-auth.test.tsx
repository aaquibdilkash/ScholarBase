/** @vitest-environment jsdom */
import React, { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRoot, type Root } from "react-dom/client";

const openAuthModal = vi.fn();
const fetchMock = vi.fn();

vi.mock("@/components/interactions/AuthModal", () => ({
  useAuthModal: () => ({ openAuthModal }),
}));
vi.mock("@/hooks/useUser", () => ({
  useUser: () => ({ user: null, loading: false }),
}));
vi.mock("@/components/interactions/ShareButton", () => ({
  ShareButton: () => null,
}));

import NetnoKitStudio from "@/components/netnokit/NetnoKitStudio";

describe("NetnoKitStudio auth guard", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    openAuthModal.mockClear();
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
    vi.stubGlobal("crypto", { randomUUID: () => "study-salt" });
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
  });

  it("opens sign-in instead of calling the protected collect API", async () => {
    await act(async () => {
      root.render(<NetnoKitStudio />);
    });

    const urlInput = container.querySelector<HTMLInputElement>("#netnokit-source-url");
    expect(urlInput).not.toBeNull();

    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      )?.set;
      setter?.call(urlInput, "https://www.youtube.com/watch?v=example");
      urlInput?.dispatchEvent(new Event("input", { bubbles: true }));
      urlInput?.dispatchEvent(new Event("change", { bubbles: true }));
    });

    await act(async () => {
      [...container.querySelectorAll("button")]
        .find((button) => button.textContent?.includes("Collect"))
        ?.click();
    });

    expect(openAuthModal).toHaveBeenCalledTimes(1);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
