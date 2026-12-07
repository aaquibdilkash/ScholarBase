/** @vitest-environment jsdom */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const createEdition = vi.hoisted(() => vi.fn());

vi.mock("@/app/actions/publishing", () => ({
  createConferenceEditionAction: createEdition,
}));

vi.mock("@/components/upload/ContentImageUploadField", () => ({
  ContentImageUploadField: () => null,
}));

import { ConferenceEditionForm } from "@/components/workspace/ConferenceEditionForm";

function setValue(element: HTMLInputElement, value: string) {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(element, value);
  element.dispatchEvent(new Event("input", { bubbles: true }));
}

describe("ConferenceEditionForm draft", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    localStorage.clear();
    createEdition.mockReset();
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    localStorage.clear();
  });

  it("keeps typed values after the action rejects them, and restores them on remount", async () => {
    createEdition.mockResolvedValue({ success: false, message: "Enter a valid DOI." });

    await act(async () => {
      root.render(<ConferenceEditionForm venueId="venue-1" />);
    });

    const year = container.querySelector<HTMLInputElement>("#venue-1-edition-year")!;
    const label = container.querySelector<HTMLInputElement>("#venue-1-edition-label")!;
    const doi = container.querySelector<HTMLInputElement>("#venue-1-edition-doi")!;

    await act(async () => {
      setValue(year, "2027");
      setValue(label, "Conference 2027");
      setValue(doi, "10.xxxx/invalid");
    });

    await act(async () => {
      container
        .querySelector("form")!
        .dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });

    expect(createEdition).toHaveBeenCalledTimes(1);
    expect(year.value).toBe("2027");
    expect(label.value).toBe("Conference 2027");
    expect(doi.value).toBe("10.xxxx/invalid");

    await act(async () => root.unmount());
    container.remove();

    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => {
      root.render(<ConferenceEditionForm venueId="venue-1" />);
    });

    expect(container.querySelector<HTMLInputElement>("#venue-1-edition-year")!.value).toBe("2027");
    expect(container.querySelector<HTMLInputElement>("#venue-1-edition-label")!.value).toBe("Conference 2027");
    expect(container.querySelector<HTMLInputElement>("#venue-1-edition-doi")!.value).toBe("10.xxxx/invalid");
  });
});
