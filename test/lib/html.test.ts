/**
 * `extractImageUrlsFromHtml` feeds the shared ImageLightbox from rich
 * content: the lightbox needs the ordered list of images in the body and the
 * index of the one that was clicked.
 */
import { describe, expect, it } from "vitest";

import { extractImageUrlsFromHtml, linkifyUrlsInHtml } from "@/lib/html";

describe("extractImageUrlsFromHtml", () => {
  it("returns an empty list for empty content", () => {
    expect(extractImageUrlsFromHtml("")).toEqual([]);
  });

  it("finds a single image", () => {
    expect(
      extractImageUrlsFromHtml('<p>a</p><img src="https://cdn.test/a.png" alt="a" />'),
    ).toEqual(["https://cdn.test/a.png"]);
  });

  it("keeps document order", () => {
    const html =
      '<img src="https://cdn.test/a.png" /><p>mid</p><img src="https://cdn.test/b.png" />';

    expect(extractImageUrlsFromHtml(html)).toEqual([
      "https://cdn.test/a.png",
      "https://cdn.test/b.png",
    ]);
  });

  it("de-duplicates repeated sources", () => {
    const html =
      '<img src="https://cdn.test/a.png" /><img src="https://cdn.test/a.png" />';

    expect(extractImageUrlsFromHtml(html)).toEqual(["https://cdn.test/a.png"]);
  });

  it("ignores images with no src", () => {
    expect(extractImageUrlsFromHtml('<img alt="broken" />')).toEqual([]);
  });

  it("ignores other tags that mention a src", () => {
    expect(extractImageUrlsFromHtml('<script src="https://cdn.test/x.js" />')).toEqual(
      [],
    );
  });

  it("ignores content with no images at all", () => {
    expect(extractImageUrlsFromHtml("<p>just text</p>")).toEqual([]);
  });

  it("handles single-quoted src attributes", () => {
    expect(extractImageUrlsFromHtml("<img src='https://cdn.test/a.png' />")).toEqual([
      "https://cdn.test/a.png",
    ]);
  });
});

describe("linkifyUrlsInHtml", () => {
  it("turns a bare URL into an anchor", () => {
    const out = linkifyUrlsInHtml("<p>see https://example.com/a</p>");

    expect(out).toContain('href="https://example.com/a"');
    expect(out).toContain(">https://example.com/a</a>");
  });

  it("keeps trailing sentence punctuation outside the anchor", () => {
    const out = linkifyUrlsInHtml("<p>see https://example.com/a.</p>");

    expect(out).toContain(">https://example.com/a</a>.");
  });

  it("does not double-link an existing anchor", () => {
    const html = '<p><a href="https://example.com">https://example.com</a></p>';

    expect(linkifyUrlsInHtml(html)).toBe(html);
  });

  it("does not link inside code", () => {
    const html = "<pre><code>https://example.com</code></pre>";

    expect(linkifyUrlsInHtml(html)).toBe(html);
  });
});
