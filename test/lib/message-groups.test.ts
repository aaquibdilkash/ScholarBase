import { describe, expect, it } from "vitest";

import {
  activeGroupParticipants,
  groupHeaderSubtitle,
  groupPeerReadCutoff,
  onlineGroupPeerCount,
} from "@/lib/message-groups";

type Peer = {
  user: { id: string };
  leftAt: string | Date | null;
};

const peer = (id: string, leftAt: string | Date | null = null): Peer => ({
  user: { id },
  leftAt,
});

describe("group membership helpers", () => {
  it("drops former members from the active participant list", () => {
    const participants = [
      peer("owner"),
      peer("active"),
      peer("former", new Date("2026-12-01T10:00:00.000Z")),
    ];

    expect(activeGroupParticipants(participants).map((p) => p.user.id)).toEqual([
      "owner",
      "active",
    ]);
  });

  it("never counts a former member as online, even while their session is up", () => {
    const participants = [
      peer("viewer"),
      peer("active"),
      peer("former", new Date("2026-12-01T10:00:00.000Z")),
    ];
    const online = new Set(["viewer", "active", "former"]);

    expect(onlineGroupPeerCount(participants, "viewer", online)).toBe(1);
  });

  it("ignores a former member's frozen read marker when computing the cutoff", () => {
    const participants = [
      peer("viewer"),
      peer("active"),
      peer("former", new Date("2026-12-01T10:00:00.000Z")),
    ];

    expect(
      groupPeerReadCutoff(participants, "viewer", {
        active: 1_000,
        former: 9_999,
      }),
    ).toBe(1_000);
  });

  it("treats a group with no active peers as having no read receipts", () => {
    const participants = [
      peer("viewer"),
      peer("former", new Date("2026-12-01T10:00:00.000Z")),
    ];

    expect(groupPeerReadCutoff(participants, "viewer", { former: 9_999 })).toBe(0);
  });

  it("labels the header from active members only and hides presence after leaving", () => {
    expect(groupHeaderSubtitle(false, 2, 0)).toBe("2 participants");
    expect(groupHeaderSubtitle(false, 1, 0)).toBe("1 participant");
    expect(groupHeaderSubtitle(false, 2, 1)).toBe("1 online");
    expect(groupHeaderSubtitle(true, 2, 1)).toBe("You left this group");
  });
});
