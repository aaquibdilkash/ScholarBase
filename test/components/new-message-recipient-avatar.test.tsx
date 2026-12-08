/**
 * @vitest-environment jsdom
 *
 * Regression: the selected-recipient card in the new-message form always
 * rendered a letter, even when the scholar had a `avatarUrl`. The avatar was
 * available from both `getScholarById` and `searchScholarsForPicker`; the card
 * just never used it.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";

import { NewMessageForm } from "@/components/messages/NewMessageForm";

vi.mock("@/components/ui/Toast", () => ({
  useToast: () => ({ toast: vi.fn() }),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), back: vi.fn(), replace: vi.fn() }),
}));
vi.mock("@/app/actions/messages", () => ({
  startConversation: vi.fn(),
  findDirectConversation: vi.fn(),
}));
vi.mock("@/hooks/useUser", () => ({
  useUser: () => ({ user: null }),
}));
vi.mock("@/components/interactions/AuthModal", () => ({
  useAuthModal: () => ({ openAuthModal: vi.fn() }),
}));
vi.mock("@/hooks/useScholarSearch", () => ({
  useScholarSearch: () => ({ results: [], isSearching: false }),
}));
vi.mock("@/hooks/useFormSubmit", () => ({
  useFormSubmit: () => ({ submitting: false, submit: vi.fn() }),
}));

const recipient = {
  id: "u-2",
  name: "rakibdilkash",
  handle: "rakibdilkash",
  avatarUrl: null as string | null,
};

describe("new message recipient avatar", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    (
      globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
    ).IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  const draw = async (avatarUrl: string | null) => {
    await act(async () => {
      root.render(
        <NewMessageForm initialRecipient={{ ...recipient, avatarUrl }} />,
      );
    });
  };

  it("renders the selected scholar's profile picture", async () => {
    await draw("https://example.com/avatar.png");

    expect(
      container.querySelector('img[src="https://example.com/avatar.png"]'),
    ).not.toBeNull();
  });

  it("keeps the initials fallback when the scholar has no picture", async () => {
    await draw(null);

    expect(container.querySelector("img")).toBeNull();
    expect(container.textContent).toContain("RA");
  });
});
