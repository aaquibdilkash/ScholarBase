import { describe, expect, it } from "vitest";

import { buildCsv } from "@/lib/journal-export";

describe("buildCsv", () => {
  it("quotes commas/quotes and neutralizes spreadsheet formula injection", () => {
    const csv = buildCsv(
      ["Title", "Note"],
      [
        ['Journal of "Energy", Vol. 1', "=SUM(A1:A2)"],
        ["Safe Journal", "+1234"],
      ],
    );
    expect(csv).toBe(
      [
        "Title,Note",
        '"Journal of ""Energy"", Vol. 1",\'=SUM(A1:A2)',
        "Safe Journal,'+1234",
      ].join("\n"),
    );
  });
});
