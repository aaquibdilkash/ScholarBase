import { describe, expect, it } from "vitest";

import {
  buildOaiHeader,
  buildOaiMetadata,
  oaiEnvelope,
  oaiErrorXml,
  oaiIdentifier,
  oaiSetSpec,
  parseOaiIdentifier,
} from "@/lib/publishing/oai-pmh";
import type { ArticleSummary, PublicVenue } from "@/lib/publishing/public";

const venue: PublicVenue = {
  id: "v-1",
  slug: "optics-review",
  name: "Optics Review",
  type: "JOURNAL",
  coverImageUrl: null,
  publisherName: "ScholarBase",
  publisherLocation: "New Delhi",
  country: "India",
  language: "English",
  subjectArea: "Physics",
  medium: "Online",
  startYear: 2026,
  issn: "1234567X",
  eissn: "23456789",
  frequency: "Quarterly",
  contactEmail: "editor@example.com",
  launchedAt: new Date("2026-01-01T00:00:00Z"),
  isPublished: true,
  isDemo: false,
  aimsAndScope: null,
  authorGuidelines: null,
  peerReviewPolicy: null,
  ethicsPolicy: null,
  editorName: "Dr. A. Sen",
  editorAffiliation: "IIT Delhi",
  editorOrcid: null,
  reviewModel: "DOUBLE_BLIND",
  licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
  createdAt: new Date("2026-01-01T00:00:00Z"),
  board: [],
};

const article: ArticleSummary = {
  id: "ms-1",
  title: "Wavefront Reconstruction <Fast>",
  abstract: "Summary abstract & notes.",
  keywords: "optics, interferometry",
  jelCodes: null,
  fundingStatement: null,
  dataAvailabilityStatement: null,
  ethicsStatement: null,
  competingInterests: null,
  aiUseStatement: null,
  doi: "10.5281/zenodo.999",
  isbn: null,
  volume: 1,
  issue: 1,
  firstPage: "1",
  lastPage: "12",
  pageRange: "1–12",
  submittedAt: new Date("2026-12-01T00:00:00Z"),
  publishedAt: new Date("2026-12-10T00:00:00Z"),
  authors: [{ name: "Ada Lovelace", affiliation: "Analytical Lab", orcid: "0000-0002-1825-0097" }],
  fileName: "paper.pdf",
  sizeBytes: 12000,
  publicationNotices: [],
};

describe("oai-pmh helpers", () => {
  it("formats setSpec and identifiers cleanly", () => {
    expect(oaiSetSpec(venue)).toBe("sbj:optics-review");
    expect(oaiIdentifier("ms-1")).toBe("oai:scholarbase.app:ms-1");
    expect(parseOaiIdentifier("oai:scholarbase.app:ms-1")).toBe("ms-1");
  });

  it("escapes and builds Dublin Core & JATS metadata inside OAI envelope", () => {
    const item = {
      venue,
      article,
      articleUrl: "https://scholarbase.app/sbj/optics-review/article/ms-1",
      datestamp: new Date("2026-12-10T12:00:00Z"),
    };
    const header = buildOaiHeader(item);
    expect(header).toContain("<setSpec>sbj:optics-review</setSpec>");

    const dc = buildOaiMetadata(item, "oai_dc");
    expect(dc).toContain("<dc:title>Wavefront Reconstruction &lt;Fast&gt;</dc:title>");
    expect(dc).toContain("<dc:creator>Ada Lovelace</dc:creator>");
    expect(dc).toContain("<dc:identifier>https://doi.org/10.5281/zenodo.999</dc:identifier>");

    const jats = buildOaiMetadata(item, "jats");
    expect(jats).not.toContain("<?xml");
    expect(jats).toContain("<article-title>Wavefront Reconstruction &lt;Fast&gt;</article-title>");

    const envelope = oaiEnvelope("https://scholarbase.app/api/oai", { verb: "GetRecord" }, `<GetRecord><record>${header}${dc}</record></GetRecord>`);
    expect(envelope).toContain("<OAI-PMH");

    const err = oaiErrorXml("https://scholarbase.app/api/oai", "badVerb", "Missing verb");
    expect(err).toContain('code="badVerb"');
  });
});
