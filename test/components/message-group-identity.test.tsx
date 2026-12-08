/**
 * @vitest-environment jsdom
 *
 * Regressions in group message identity and action-menu stacking:
 *
 *  1. The sender line repeated the raw `@handle` next to the display name on
 *     every group bubble. Auto-generated handles look like noise in a thread;
 *     the name alone identifies the sender, with the handle kept as a tooltip.
 *  2. The kebab button created its own `z-menu` stacking context, so on mobile
 *     the dots painted *above* the header's group-actions dropdown.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";

import { MessageItem } from "@/components/messages/MessageItem";
import type { SentMessage } from "@/components/messages/MessageInputForm";

vi.mock("@/components/ui/Toast", () => ({
  useToast: () => ({ toast: vi.fn() }),
}));

const sender = {
  id: "u-2",
  name: "Random",
  handle: "randomlie3",
  avatarUrl: null,
};

const message: SentMessage = {
  id: "m-1",
  body: "hello",
  conversationId: "c-1",
  senderId: sender.id,
  createdAt: new Date("2026-12-01T10:00:00.000Z"),
  sender,
};

describe("group message identity", () => {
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

  it("shows the display name only and keeps the handle as a tooltip", async () => {
    await act(async () => {
      root.render(
        <MessageItem
          message={message}
          currentUserId="u-1"
          otherParticipantLastReadAt={new Date(0)}
          showSenderIdentity
        />,
      );
    });

    const identity = container.querySelector(
      'a[title="@randomlie3"]',
    ) as HTMLAnchorElement | null;
    expect(identity?.textContent).toBe("Random");
    expect(container.textContent).not.toContain("@randomlie3");
  });

  it("falls back to the handle when the sender has no display name", async () => {
    await act(async () => {
      root.render(
        <MessageItem
          message={{ ...message, sender: { ...sender, name: null } }}
          currentUserId="u-1"
          otherParticipantLastReadAt={new Date(0)}
          showSenderIdentity
        />,
      );
    });

    expect(container.textContent).toContain("@randomlie3");
  });

  it("does not stack the message kebab above the header dropdown", async () => {
    await act(async () => {
      root.render(
        <MessageItem
          message={message}
          currentUserId="u-1"
          otherParticipantLastReadAt={new Date(0)}
        />,
      );
    });

    const kebab = container.querySelector(
      'button[aria-label="Message actions"]',
    );
    expect(kebab?.parentElement?.className).not.toContain("z-menu");
  });
});
