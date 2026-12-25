/** @vitest-environment jsdom */
import { act } from "react";
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRoot, type Root } from "react-dom/client";

const openAuthModal = vi.fn();
const fetchMock = vi.fn();

vi.mock("@/components/interactions/AuthModal", () => ({
  useAuthModal: () => ({ openAuthModal }),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));
vi.mock("@/hooks/useUser", () => ({
  useUser: () => ({ user: null, loading: false }),
}));
vi.mock("@/components/ui/Toast", () => ({
  useToast: () => ({ toast: vi.fn() }),
}));

import { SurveyResultsView } from "@/components/surveys/SurveyResultsView";

describe("SurveyResultsView export auth guard", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    openAuthModal.mockClear();
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
  });

  it("opens the sign-in modal without calling the protected export API", async () => {
    await act(async () => {
      root.render(
        <SurveyResultsView
          survey={{ id: "s1", title: "Survey", totalResponses: 1, questions: [] } as never}
          surveyId="s1"
        />,
      );
    });

    await act(async () => {
      container.querySelector("button")?.click();
    });

    expect(openAuthModal).toHaveBeenCalledTimes(1);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
