/**
 * Field chrome conventions.
 *
 * `(Optional)` is the one marker every optional field uses, and the counter
 * only appears when a hard limit exists. Locking both down keeps forms from
 * drifting back to per-module label/counter implementations.
 */
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

import { TextField } from "@/components/ui/TextField";
import { FieldLabel } from "@/components/ui/FieldLabel";

describe("FieldLabel", () => {
  it("marks an optional field explicitly", () => {
    const html = renderToStaticMarkup(<FieldLabel optional>Publisher</FieldLabel>);
    expect(html).toContain("(Optional)");
  });

  it("leaves a required field unmarked", () => {
    const html = renderToStaticMarkup(<FieldLabel>Title</FieldLabel>);
    expect(html).not.toContain("(Optional)");
  });
});

describe("TextField", () => {
  it("renders the optional marker and a counter when bounded", () => {
    const html = renderToStaticMarkup(
      <TextField
        id="publisher"
        name="publisher"
        label="Publisher"
        optional
        maxLength={20}
        defaultValue="Elsevier"
      />,
    );

    expect(html).toContain("(Optional)");
    expect(html).toContain("8/20 characters");
  });

  it("omits the counter when there is no limit", () => {
    const html = renderToStaticMarkup(
      <TextField id="year" name="year" label="Year" defaultValue="2026" />,
    );

    expect(html).not.toContain("characters");
  });

  it("announces a validation error", () => {
    const html = renderToStaticMarkup(
      <TextField
        id="name"
        name="name"
        label="Name"
        defaultValue="A"
        error="Name is too short."
      />,
    );

    expect(html).toContain('role="alert"');
    expect(html).toContain("Name is too short.");
    expect(html).toContain('aria-invalid="true"');
  });
});
