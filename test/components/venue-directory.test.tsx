/** @vitest-environment jsdom */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

vi.mock("next/image", () => ({
  default: ({ src, alt, ...rest }: { src: string; alt: string }) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={alt} {...rest} />
  ),
}));

import { VenueDirectory } from "@/components/publishing/VenueDirectory";

describe("VenueDirectory", () => {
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

  it("renders ISSN/e-ISSN, bibliographic facts, review model, and search input", async () => {
    await act(async () => {
      root.render(
        <VenueDirectory
          type="JOURNAL"
          nextCursor={null}
          query="optics"
          venues={[
            {
              slug: "optics-journal",
              name: "Indian Journal of Optics",
              coverImageUrl: null,
              publisherName: "ScholarBase",
              publisherLocation: "New Delhi 110001",
              country: "India",
              language: "English",
              subjectArea: "Optics & Photonics",
              medium: "Online",
              startYear: 2026,
              aimsAndScope: "<p>Research in photonics.</p>",
              issn: "12345679",
              eissn: "03785955",
              frequency: "Quarterly",
              editorName: "Dr Asha Rao",
              launchedAt: new Date("2026-01-01T00:00:00Z"),
              reviewModel: "DOUBLE_BLIND",
              _count: { manuscripts: 6 },
            },
          ]}
        />,
      );
    });

    const text = container.textContent ?? "";
    expect(text).toContain("Indian Journal of Optics");
    expect(text).toContain("Optics & Photonics");
    expect(text).toContain("ISSN 1234-5679");
    expect(text).toContain("e-ISSN 0378-5955");
    expect(text).toContain("Double-blind");
    expect(text).toContain("Est. 2026");
    expect(text).toContain("New Delhi 110001 · India");
    expect(text).toContain("6 articles");
    const search = container.querySelector<HTMLInputElement>('input[name="q"]')!;
    expect(search.value).toBe("optics");
  });
});
