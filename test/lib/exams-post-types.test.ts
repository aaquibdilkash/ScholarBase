import { describe, expect, it } from "vitest";

import {
  EXAM_POST_TYPES,
  EXAM_POST_TYPE_CONFIG,
  examActivityLabel,
  examBadgeLabel,
  examDeadlinePrefix,
  examLinkActions,
  getExamPostTypeMeta,
  parseExamPostType,
} from "@/lib/exams/post-types";

describe("exam post type vocabulary", () => {
  it("parses all 10 post types case-insensitively and rejects unknown values", () => {
    for (const postType of EXAM_POST_TYPES) {
      expect(parseExamPostType(postType.toLowerCase())).toBe(postType);
      expect(parseExamPostType(`  ${postType} `)).toBe(postType);
    }
    expect(parseExamPostType("RESULT")).toBeNull();
    expect(parseExamPostType(null)).toBeNull();
    expect(parseExamPostType(undefined)).toBeNull();
  });

  it("assigns realistic deadline modes across the exam lifecycle", () => {
    expect(getExamPostTypeMeta("EXAM_NOTIFICATION").deadlineMode).toBe("required");
    expect(getExamPostTypeMeta("RESULT_NOTIFICATION").deadlineMode).toBe("none");
    expect(getExamPostTypeMeta("CITY_INTIMATION").deadlineMode).toBe("none");
    expect(getExamPostTypeMeta("CUTOFF").deadlineMode).toBe("none");
    expect(getExamPostTypeMeta("ADMIT_CARD").deadlineMode).toBe("optional");
    expect(getExamPostTypeMeta("ANSWER_KEY").deadlineMode).toBe("optional");
    expect(getExamPostTypeMeta("CORRECTION_WINDOW").deadlineMode).toBe("optional");
    expect(getExamPostTypeMeta("EXAM_SCHEDULE").deadlineMode).toBe("optional");
    expect(getExamPostTypeMeta("COUNSELLING").deadlineMode).toBe("optional");
    expect(getExamPostTypeMeta("OTHER").deadlineMode).toBe("optional");
  });

  it("provides badge, deadline prefix, and activity labels for every post type", () => {
    expect(examBadgeLabel("ADMIT_CARD")).toBe("Admit Card");
    expect(examBadgeLabel("CITY_INTIMATION")).toBe("City Intimation");
    expect(examBadgeLabel("CUTOFF")).toBe("Cut-off");
    expect(examBadgeLabel("CORRECTION_WINDOW")).toBe("Correction Window");
    expect(examBadgeLabel(null)).toBe(
      EXAM_POST_TYPE_CONFIG.RESULT_NOTIFICATION.label,
    );

    expect(examDeadlinePrefix("EXAM_NOTIFICATION")).toBe("Apply by");
    expect(examDeadlinePrefix("ANSWER_KEY")).toBe("Challenge by");
    expect(examDeadlinePrefix("CORRECTION_WINDOW")).toBe("Correct by");
    expect(examActivityLabel("ADMIT_CARD")).toBe("admit card notice");
  });
});

describe("examLinkActions", () => {
  const notificationLink = "https://example.org/notification";
  const checkOrApplyLink = "https://example.org/portal";

  it("leads an exam notification with the official notice", () => {
    const { primary, secondary } = examLinkActions("EXAM_NOTIFICATION", {
      notificationLink,
      checkOrApplyLink,
    });
    expect(primary).toEqual({
      href: notificationLink,
      label: "View official notification",
    });
    expect(secondary).toEqual({
      href: checkOrApplyLink,
      label: "Apply / check details",
    });
  });

  it("leads candidate-action post types with their action button", () => {
    expect(
      examLinkActions("ADMIT_CARD", { notificationLink, checkOrApplyLink })
        .primary,
    ).toEqual({
      href: checkOrApplyLink,
      label: "Download admit card",
    });

    expect(
      examLinkActions("RESULT_NOTIFICATION", {
        notificationLink,
        checkOrApplyLink,
      }).primary,
    ).toEqual({
      href: checkOrApplyLink,
      label: "Check result",
    });

    expect(
      examLinkActions("ANSWER_KEY", { notificationLink, checkOrApplyLink })
        .primary,
    ).toEqual({
      href: checkOrApplyLink,
      label: "Check answer key",
    });
  });

  it("promotes the only available link and omits a missing one", () => {
    const onlyNotification = examLinkActions("RESULT_NOTIFICATION", {
      notificationLink,
    });
    expect(onlyNotification.primary).toEqual({
      href: notificationLink,
      label: "View official notification",
    });
    expect(onlyNotification.secondary).toBeNull();

    const onlyCheck = examLinkActions("EXAM_NOTIFICATION", {
      checkOrApplyLink,
    });
    expect(onlyCheck.primary).toEqual({
      href: checkOrApplyLink,
      label: "Apply / check details",
    });
    expect(onlyCheck.secondary).toBeNull();
  });

  it("returns no actions when both links are absent", () => {
    expect(examLinkActions("RESULT_NOTIFICATION", {})).toEqual({
      primary: null,
      secondary: null,
    });
  });
});
