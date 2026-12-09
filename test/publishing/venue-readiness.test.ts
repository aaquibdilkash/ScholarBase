import { describe, expect, it } from "vitest";

import { venuePublishRequirements } from "@/lib/publishing/venue-readiness";

const READY = {
  editorName: "Dr. Asha Rao",
  aimsAndScope: "Peer-reviewed research in optics.",
  slug: "indian-journal-of-optics",
  boardMemberCount: 3,
};

describe("venuePublishRequirements", () => {
  it("returns nothing when every requirement is met", () => {
    expect(venuePublishRequirements(READY)).toEqual([]);
  });

  it("lists each missing item in the order the publish message shows", () => {
    expect(
      venuePublishRequirements({
        editorName: null,
        aimsAndScope: "   ",
        slug: "ab",
        boardMemberCount: 0,
      }),
    ).toEqual([
      "a named editor-in-chief",
      "aims & scope",
      "at least one editorial board member",
      "a valid slug",
    ]);
  });

  it("reports only what is actually missing", () => {
    expect(
      venuePublishRequirements({ ...READY, boardMemberCount: 0 }),
    ).toEqual(["at least one editorial board member"]);
  });

  it("treats a whitespace-only editor name as missing", () => {
    expect(venuePublishRequirements({ ...READY, editorName: "  " })).toEqual([
      "a named editor-in-chief",
    ]);
  });

  it("accepts a three-character slug", () => {
    expect(venuePublishRequirements({ ...READY, slug: "abc" })).toEqual([]);
  });
});
