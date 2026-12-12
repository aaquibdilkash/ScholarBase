/**
 * @vitest-environment jsdom
 *
 * Regression coverage ensuring TrendingList dispatches `course`, `grant`,
 * and `examQuestion` items to their card components rather than returning null.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";

vi.mock("@/components/courses/CourseCard", () => ({
  CourseCard: ({ course }: { course: { title: string } }) => (
    <div data-testid="course-card">{course.title}</div>
  ),
}));
vi.mock("@/components/grants/ResearchGrantCard", () => ({
  ResearchGrantCard: ({ grant }: { grant: { title: string } }) => (
    <div data-testid="grant-card">{grant.title}</div>
  ),
}));
vi.mock("@/components/exam-prep/ExamQuestionCard", () => ({
  ExamQuestionCard: ({ question }: { question: { stem: string } }) => (
    <div data-testid="exam-question-card">{question.stem}</div>
  ),
}));
vi.mock("@/components/academic-positions/AcademicPositionCard", () => ({
  AcademicPositionCard: () => null,
}));
vi.mock("@/components/admissions/AdmissionCard", () => ({
  AdmissionCard: () => null,
}));
vi.mock("@/components/call-for-papers/CallForPaperCard", () => ({
  CallForPaperCard: () => null,
}));
vi.mock("@/components/blogs/ArticleCard", () => ({
  ArticleCard: () => null,
}));
vi.mock("@/components/supervisor/SupervisorCard", () => ({
  SupervisorCard: () => null,
}));
vi.mock("@/components/feed/SocialPostCard", () => ({
  SocialPostCard: () => null,
}));
vi.mock("@/components/scholars/ScholarCard", () => ({
  ScholarCard: () => null,
}));
vi.mock("@/components/journals/JournalCard", () => ({
  JournalCard: () => null,
}));
vi.mock("@/components/research-tools/ResearchToolCard", () => ({
  ResearchToolCard: () => null,
}));
vi.mock("@/components/help/HelpPostCard", () => ({
  HelpPostCard: () => null,
}));
vi.mock("@/components/contributions/ContributionCard", () => ({
  ContributionCard: () => null,
}));
vi.mock("@/components/exams/ExamCard", () => ({
  ExamCard: () => null,
}));
vi.mock("@/components/surveys/SurveyCard", () => ({
  SurveyCard: () => null,
}));

import { TrendingList } from "@/components/feed/TrendingList";
import type { TrendingItem } from "@/types/trending";

describe("TrendingList card dispatch", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.restoreAllMocks();
  });

  it("renders course, grant, and examQuestion trending items", async () => {
    const items = [
      { id: "c-1", type: "course", title: "Quantitative Research Methods" },
      { id: "g-1", type: "grant", title: "ICSSR Major Research Grant" },
      { id: "q-1", type: "examQuestion", stem: "Which test is non-parametric?" },
    ] as unknown as TrendingItem[];

    await act(async () => {
      root.render(<TrendingList items={items} currentUserId="u-1" />);
    });

    expect(
      container.querySelector('[data-testid="course-card"]')?.textContent,
    ).toBe("Quantitative Research Methods");
    expect(
      container.querySelector('[data-testid="grant-card"]')?.textContent,
    ).toBe("ICSSR Major Research Grant");
    expect(
      container.querySelector('[data-testid="exam-question-card"]')?.textContent,
    ).toBe("Which test is non-parametric?");
  });

  it("renders the empty state when there are no trending items", async () => {
    await act(async () => {
      root.render(<TrendingList items={[]} currentUserId="u-1" />);
    });

    expect(container.textContent).toContain("No trending items right now.");
  });
});

