import { describe, expect, it } from "vitest";

import {
  issnReadinessChecklist,
  venuePublishRequirements,
} from "@/lib/publishing/venue-readiness";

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

describe("issnReadinessChecklist", () => {
  it("marks all checks satisfied when bibliographic metadata, policies, board, and 5 articles exist", () => {
    const items = issnReadinessChecklist({
      publisherLocation: "New Delhi 110001",
      country: "India",
      language: "English",
      frequency: "Quarterly",
      medium: "Online",
      startYear: 2026,
      editorName: "Dr Asha Rao",
      editorAffiliation: "IIT Delhi",
      contactEmail: "editor@optics.example",
      aimsAndScope: "Optics",
      peerReviewPolicy: "Double-blind",
      ethicsPolicy: "COPE",
      boardMemberCount: 4,
      publishedArticleCount: 5,
    });

    expect(items.every((item) => item.satisfied)).toBe(true);
  });

  it("flags missing publisher postal address and inaugural content count below 5", () => {
    const items = issnReadinessChecklist({
      publisherLocation: "",
      country: "India",
      language: "English",
      frequency: "Quarterly",
      medium: "Online",
      startYear: 2026,
      editorName: "Dr Asha Rao",
      editorAffiliation: "IIT Delhi",
      contactEmail: "editor@optics.example",
      aimsAndScope: "Optics",
      peerReviewPolicy: "Double-blind",
      ethicsPolicy: "COPE",
      boardMemberCount: 2,
      publishedArticleCount: 2,
    });

    const unsatisfied = items.filter((item) => !item.satisfied).map((item) => item.id);
    expect(unsatisfied).toEqual(["publisher-address", "board", "content"]);
  });
});
