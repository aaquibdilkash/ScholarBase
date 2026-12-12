import { describe, expect, it } from "vitest";
import { readFormValue } from "@/lib/form";

describe("readFormValue", () => {
  it("normalizes CRLF and lone CR line endings to LF so character caps match the browser", () => {
    const fd = new FormData();
    const tenLines = Array.from({ length: 11 }, () => "a".repeat(544)).join("\r\n");
    // Browser textarea length with LF would be 11 * 544 + 10 = 5994; with CRLF it is 6004.
    fd.set("comments", tenLines);

    const normalized = readFormValue(fd, "comments");

    expect(normalized).not.toContain("\r");
    expect(normalized.length).toBe(5994);
  });
});
