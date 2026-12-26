/** @vitest-environment jsdom */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/app/actions/manuscripts", () => ({
  inviteAuthorToJournalAction: vi.fn(async () => ({ success: true, message: "Invited." })),
}));

import { TransferInvitePanel } from "@/components/workspace/TransferInvitePanel";

describe("TransferInvitePanel", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    (
      globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }
    ).IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it("excludes target journals where the editor holds a conflict seat and explains why", async () => {
    await act(async () => {
      root.render(
        <TransferInvitePanel
          candidates={[
            {
              id: "ms-1",
              title: "Extended Conference Paper",
              authorName: "Author A",
              authorEmail: "a@example.com",
              conferenceName: "Conf X",
              invitations: [],
              transferredVenueIds: [],
            },
          ]}
          journals={[
            { id: "j-blocked", name: "Blocked Journal" },
            { id: "j-open", name: "Open Journal" },
          ]}
          blockedVenueIds={["j-blocked"]}
        />,
      );
    });

    const options = Array.from(container.querySelectorAll("select option")).map((o) =>
      o.textContent?.trim(),
    );
    expect(options).toEqual(["Open Journal"]);
    expect(container.textContent).toContain("Blocked Journal");
  });
});
