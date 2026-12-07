/**
 * Mentions are stored as JSON beside the content, so the body only has plain
 * `@handle` text. These helpers turn known handles back into profile links
 * without touching unknown handles, existing anchors, or code.
 */
import { describe, expect, it } from "vitest";

import {
  buildMentionMap,
  linkifyMentionsInHtml,
  linkifyMentionsInMarkdown,
} from "@/lib/mentions";

const mentions = [
  { id: "user_1", handle: "kakhsha_dilkash" },
  { id: "user_2", handle: "scholar_two" },
];

describe("buildMentionMap", () => {
  it("ignores entries without a handle", () => {
    const map = buildMentionMap([{ id: "user_1", handle: null }]);

    expect(map.size).toBe(0);
  });

  it("normalises handles to lower case", () => {
    const map = buildMentionMap([{ id: "user_1", handle: "Scholar_One" }]);

    expect(map.get("scholar_one")).toBe("user_1");
  });
});

describe("linkifyMentionsInHtml", () => {
  it("links a known mention inside a paragraph", () => {
    const out = linkifyMentionsInHtml(
      "<p>@kakhsha_dilkash implemented the editor component...</p>",
      mentions,
    );

    expect(out).toContain('href="/scholars/user_1"');
    expect(out).toContain(">@kakhsha_dilkash</a>");
  });

  it("leaves unknown handles as plain text", () => {
    const out = linkifyMentionsInHtml("<p>@nobody</p>", mentions);

    expect(out).toBe("<p>@nobody</p>");
  });

  it("does not nest a link inside an existing anchor", () => {
    const out = linkifyMentionsInHtml(
      '<p><a href="/x">@kakhsha_dilkash</a></p>',
      mentions,
    );

    expect(out).toBe('<p><a href="/x">@kakhsha_dilkash</a></p>');
  });

  it("does not link inside code blocks", () => {
    const out = linkifyMentionsInHtml(
      "<pre><code>@kakhsha_dilkash</code></pre>",
      mentions,
    );

    expect(out).toBe("<pre><code>@kakhsha_dilkash</code></pre>");
  });

  it("does not match an email address", () => {
    const out = linkifyMentionsInHtml("<p>a@kakhsha_dilkash.com</p>", mentions);

    expect(out).toBe("<p>a@kakhsha_dilkash.com</p>");
  });

  it("returns the content unchanged when there are no mentions", () => {
    const html = "<p>@kakhsha_dilkash</p>";

    expect(linkifyMentionsInHtml(html, null)).toBe(html);
    expect(linkifyMentionsInHtml(html, [])).toBe(html);
  });
});

describe("linkifyMentionsInMarkdown", () => {
  it("turns a known mention into a markdown link", () => {
    expect(
      linkifyMentionsInMarkdown("hi @scholar_two", mentions),
    ).toBe("hi [@scholar_two](/scholars/user_2)");
  });

  it("leaves inline code untouched", () => {
    expect(
      linkifyMentionsInMarkdown("`@scholar_two` and @scholar_two", mentions),
    ).toBe("`@scholar_two` and [@scholar_two](/scholars/user_2)");
  });
});
