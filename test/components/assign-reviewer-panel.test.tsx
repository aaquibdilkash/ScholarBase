/** @vitest-environment jsdom */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const assignReviewer = vi.hoisted(() => vi.fn());

vi.mock("@/app/actions/reviews", () => ({
  assignReviewerAction: assignReviewer,
}));

import { AssignReviewerPanel } from "@/components/workspace/AssignReviewerPanel";
import { ToastProvider } from "@/components/ui/Toast";

function setValue(element: HTMLInputElement, value: string) {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(
    element,
    value,
  );
  element.dispatchEvent(new Event("input", { bubbles: true }));
}

describe("AssignReviewerPanel", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    (
      globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }
    ).IS_REACT_ACT_ENVIRONMENT = true;
    assignReviewer.mockReset();
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it("clears the reviewer email field after a successful assignment", async () => {
    assignReviewer.mockResolvedValue({
      success: true,
      message: "Assigned Rakib to review this manuscript.",
    });

    await act(async () => {
      root.render(
        <ToastProvider>
          <AssignReviewerPanel manuscriptId="ms-1" />
        </ToastProvider>,
      );
    });

    const input = container.querySelector<HTMLInputElement>("#assign-reviewer-email")!;
    await act(async () => {
      setValue(input, "rakib@example.edu");
    });
    expect(input.value).toBe("rakib@example.edu");

    await act(async () => {
      const form = container.querySelector("form")!;
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
      await new Promise((resolve) => setTimeout(resolve, 20));
    });

    expect(assignReviewer).toHaveBeenCalledTimes(1);
    expect(input.value).toBe("");
  });

  it("keeps the typed email when assignment fails", async () => {
    assignReviewer.mockResolvedValue({
      success: false,
      message: "No ScholarBase account uses that email.",
    });

    await act(async () => {
      root.render(
        <ToastProvider>
          <AssignReviewerPanel manuscriptId="ms-1" />
        </ToastProvider>,
      );
    });

    const input = container.querySelector<HTMLInputElement>("#assign-reviewer-email")!;
    await act(async () => {
      setValue(input, "missing@example.edu");
    });

    await act(async () => {
      const form = container.querySelector("form")!;
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
      await new Promise((resolve) => setTimeout(resolve, 20));
    });

    expect(input.value).toBe("missing@example.edu");
  });
});
