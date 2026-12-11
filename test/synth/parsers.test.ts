import { describe, expect, it } from "vitest";
import {
  deduplicateRecords,
  normalizeDoi,
  parseBibliographicCsv,
  parseBibliographicFile,
  parseBibtex,
  parseRis,
  serializeToBibtex,
  serializeToRis,
} from "@/lib/synth/parsers";

describe("normalizeDoi", () => {
  it("strips resolver URLs, prefixes, and trailing punctuation", () => {
    expect(normalizeDoi("https://doi.org/10.1016/J.JFINEC.2024.01.")).toBe(
      "10.1016/j.jfinec.2024.01",
    );
    expect(normalizeDoi("doi: 10.1111/jofi.13001")).toBe("10.1111/jofi.13001");
    expect(normalizeDoi("not-a-doi")).toBeNull();
  });
});

describe("RIS / BibTeX / CSV parsers", () => {
  it("parses RIS records including multi-line abstracts and ISSNs", () => {
    const ris = `TY  - JOUR
TI  - Green Bonds and Firm Value
AU  - Smith, Jane
AU  - Patel, Aarav
PY  - 2024
JO  - Journal of Corporate Finance
SN  - 0929-1199
DO  - https://doi.org/10.1016/j.jcorpfin.2024.102
AB  - This paper examines green bonds
  across emerging economies.
ER  -`;

    const records = parseRis(ris);
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({
      title: "Green Bonds and Firm Value",
      authors: ["Smith, Jane", "Patel, Aarav"],
      publicationYear: 2024,
      journalName: "Journal of Corporate Finance",
      journalIssn: "09291199",
      doi: "10.1016/j.jcorpfin.2024.102",
      abstract: "This paper examines green bonds across emerging economies.",
    });
  });

  it("parses BibTeX entries cleanly", () => {
    const bib = `@article{doe2023,
  title = {SmartPLS in Management Research},
  author = {Doe, John and Lee, Min},
  journal = {Journal of Business Research},
  year = {2023},
  issn = {0148-2963},
  doi = {10.1016/j.jbusres.2023.113}
}`;
    const records = parseBibtex(bib);
    expect(records).toHaveLength(1);
    expect(records[0].authors).toEqual(["Doe, John", "Lee, Min"]);
    expect(records[0].journalIssn).toBe("01482963");
    expect(records[0].publicationYear).toBe(2023);
  });

  it("parses Scopus-style CSV exports", () => {
    const csv = `Authors,Title,Year,Source title,DOI,ISSN
"Khan, A.; Roy, B.","AI Adoption in Banking",2025,"Technological Forecasting",10.1016/j.techfore.2025.1,0040-1625`;
    const records = parseBibliographicCsv(csv);
    expect(records).toHaveLength(1);
    expect(records[0].title).toBe("AI Adoption in Banking");
    expect(records[0].journalIssn).toBe("00401625");
  });

  it("auto-detects file format via parseBibliographicFile", () => {
    const bib = `@article{k1, title={Test Paper}, year={2022}}`;
    expect(parseBibliographicFile("export.txt", bib)).toHaveLength(1);
  });
});

describe("deduplicateRecords & serializers", () => {
  it("removes duplicates by DOI and normalized title+year", () => {
    const res = deduplicateRecords(
      [
        { title: "ESG & Returns!", doi: "10.1000/abc", publicationYear: 2023 },
        { title: "ESG and Returns", doi: "https://doi.org/10.1000/ABC", publicationYear: 2023 },
        { title: "ESG & Returns", doi: null, publicationYear: 2023 },
        { title: "Unique Study", doi: null, publicationYear: 2024 },
      ],
      { dois: new Set(), titleKeys: new Set() },
    );

    expect(res.unique).toHaveLength(2);
    expect(res.duplicatesSkipped).toBe(2);
  });

  it("serializes records back to valid BibTeX and RIS", () => {
    const sample = [
      {
        title: "Carbon Risk Pricing",
        authors: ["Patel, R."],
        publicationYear: 2024,
        journalName: "Finance Research Letters",
        journalIssn: "1544-6123",
        doi: "10.1016/j.frl.2024.1",
        abstract: "We test carbon premia.",
        landingUrl: "https://doi.org/10.1016/j.frl.2024.1",
        tags: ["ABDC A"],
      },
    ];
    expect(serializeToBibtex(sample)).toContain("@article{patel2024_1,");
    expect(serializeToRis(sample)).toContain("SN  - 1544-6123");
  });
});
