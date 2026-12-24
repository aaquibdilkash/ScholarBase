/** @vitest-environment jsdom */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { InstitutionDomainRequestActionsDropdown } from "@/components/admin/InstitutionDomainRequestActionsDropdown";

describe("InstitutionDomainRequestActionsDropdown", () => {
  let container: HTMLDivElement;
  let root: Root;
  const onReview = vi.fn();

  beforeEach(() => {
    (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    onReview.mockClear();
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    document.body.innerHTML = "";
  });

  const draw = (disabled = false) => act(() => {
    root.render(
      <InstitutionDomainRequestActionsDropdown
        institutionName="Infinity Research"
        disabled={disabled}
        onReview={onReview}
      />,
    );
  });

  const openMenu = () => act(() => {
    container.querySelector<HTMLButtonElement>('button[aria-label="Actions for Infinity Research"]')?.click();
  });

  it("shows approve and reject actions in the three-dot menu", () => {
    draw();
    openMenu();
    expect(document.body.textContent).toContain("Approve request");
    expect(document.body.textContent).toContain("Reject request");
  });

  it("routes each menu action to the matching review status", () => {
    draw();
    openMenu();
    act(() => {
      Array.from(document.querySelectorAll("button")).find((button) => button.textContent?.trim() === "Reject request")?.click();
    });
    expect(onReview).toHaveBeenCalledWith("REJECTED");
  });

  it("approves from the menu", () => {
    draw();
    openMenu();
    act(() => {
      Array.from(document.querySelectorAll("button")).find((button) => button.textContent?.trim() === "Approve request")?.click();
    });
    expect(onReview).toHaveBeenCalledWith("APPROVED");
  });

  it("disables the trigger while a review is pending", () => {
    draw(true);
    expect(container.querySelector<HTMLButtonElement>("button")?.disabled).toBe(true);
  });
});
