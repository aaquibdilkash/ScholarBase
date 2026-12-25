import { describe, expect, it } from "vitest";
import {
  normalizeJournalTitleKey,
  resolveJournalTierBadge,
} from "@/lib/synth/journal-tiers";
import {
  computeBinaryEffect,
  computeFishersZ,
  computeHedgesG,
  formatPValue,
  runLeaveOneOut,
  runMetaAnalysis,
} from "@/lib/synth/meta-analysis";
import {
  findFuzzyDuplicates,
  parseBibliographicFile,
  parseEndnoteEnw,
  parseEndnoteXml,
  parsePubMedNbib,
  parseWosCiw,
} from "@/lib/synth/parsers";
import { computeOverallRob, ROB_TEMPLATES } from "@/lib/synth/rob-templates";

describe("Journal tier normalized title matching", () => {
  it("normalizes leading 'The', ampersands, and punctuation", () => {
    expect(normalizeJournalTitleKey("The British Accounting Review")).toBe(
      "british accounting review",
    );
    expect(
      normalizeJournalTitleKey("Journal of Sustainable Finance & Investment"),
    ).toBe("journal of sustainable finance and investment");
  });

  it("falls back to normalized title lookup when ISSN is absent", () => {
    const badge = {
      journalId: "j-bar",
      journalTitle: "The British Accounting Review",
      abdcRanking: "A" as const,
      scopusQuartile: "Q1" as const,
      scopusIndexStatus: "VERIFIED" as const,
      sjrQuartile: "Q1" as const,
      wosIndex: "SSCI" as const,
      wosQuartile: "Q1" as const,
      jcrImpactFactor: 5.5,
      jcrQuartile: "Q1" as const,
      openAccess: "HYBRID" as const,
      openAlexDoajListed: false,
      openAlexSourceId: "S999",
    };

    const hit = resolveJournalTierBadge(
      {
        byOpenAlexId: {},
        byIssn: {},
        byTitle: { "british accounting review": badge },
      },
      { issns: [null], journalTitle: "British Accounting Review" },
    );
    expect(hit).toEqual(badge);
  });
});

describe("Extended bibliographic parsers (.nbib, .ciw, .enw, .xml) & fuzzy dedup", () => {
  it("parses PubMed .nbib records", () => {
    const nbib = `PMID- 12345678
TI  - Randomised trial of peer feedback in higher education
FAU - Smith, Alice
FAU - Patel, Raj
DP  - 2024 Mar
JT  - Medical Education
IS  - 0308-0110 (Print)
LID - 10.1111/medu.12345 [doi]
AB  - A multi-center trial evaluating feedback literacy.`;

    const recs = parsePubMedNbib(nbib);
    expect(recs).toHaveLength(1);
    expect(recs[0]).toMatchObject({
      sourceFormat: "nbib",
      publicationYear: 2024,
      doi: "10.1111/medu.12345",
      journalIssn: "03080110",
    });
    expect(parseBibliographicFile("pubmed.nbib", nbib)).toHaveLength(1);
  });

  it("parses Web of Science .ciw records", () => {
    const ciw = `FN Clarivate Analytics Web of Science
PT J
AU Doe, J
TI Carbon pricing and firm innovation
SO Energy Economics
PY 2023
DI 10.1016/j.eneco.2023.100001
SN 0140-9883
ER`;

    const recs = parseWosCiw(ciw);
    expect(recs).toHaveLength(1);
    expect(recs[0]).toMatchObject({
      sourceFormat: "ciw",
      journalName: "Energy Economics",
      doi: "10.1016/j.eneco.2023.100001",
    });
  });

  it("parses EndNote .enw and .xml records", () => {
    const enw = `%0 Journal Article
%A Lee, Min
%T Deep learning for satellite flood mapping
%J Remote Sensing of Environment
%D 2025
%R 10.1016/j.rse.2025.001`;
    expect(parseEndnoteEnw(enw)[0]).toMatchObject({
      sourceFormat: "enw",
      publicationYear: 2025,
    });

    const xml = `<xml><records><record><titles><title>Mixed methods in rural education</title></titles><contributors><authors><author>Rao, Priya</author></authors></contributors><dates><year>2022</year></dates><electronic-resource-num>10.1000/edu.22</electronic-resource-num></record></records></xml>`;
    expect(parseEndnoteXml(xml)[0]).toMatchObject({
      sourceFormat: "xml",
      doi: "10.1000/edu.22",
      publicationYear: 2022,
    });
  });

  it("detects fuzzy near-duplicate titles within a 1-year window", () => {
    const pairs = findFuzzyDuplicates([
      {
        id: "1",
        title: "ESG Disclosure and Cost of Capital: Evidence from Emerging Markets",
        publicationYear: 2023,
      },
      {
        id: "2",
        title: "ESG disclosure and cost of capital evidence from emerging markets (Preprint)",
        publicationYear: 2022,
      },
      {
        id: "3",
        title: "Quantum Error Correction with Surface Codes",
        publicationYear: 2023,
      },
    ]);
    expect(pairs).toHaveLength(1);
    expect(pairs[0].aId).toBe("1");
    expect(pairs[0].bId).toBe("2");
  });
});

describe("Risk of Bias templates & Meta-Analysis engine", () => {
  it("computes overall Risk of Bias across domains", () => {
    expect(ROB_TEMPLATES.length).toBeGreaterThanOrEqual(7);
    expect(computeOverallRob(["LOW", "LOW", "UNASSESSED"])).toBe("LOW");
    expect(computeOverallRob(["LOW", "SOME_CONCERNS"])).toBe("SOME_CONCERNS");
    expect(computeOverallRob(["LOW", "HIGH", "SOME_CONCERNS"])).toBe("HIGH");
    expect(computeOverallRob(["UNASSESSED"])).toBe("UNASSESSED");
  });

  it("runs inverse-variance Fixed/Random meta-analysis, Egger's test, and leave-one-out", () => {
    const studies = [
      { id: "s1", label: "Alpha (2020)", effect: 0.4, standardError: 0.1 },
      { id: "s2", label: "Beta (2021)", effect: 0.5, standardError: 0.12 },
      { id: "s3", label: "Gamma (2022)", effect: 0.3, standardError: 0.15 },
      { id: "s4", label: "Delta (2023)", effect: 0.6, standardError: 0.11 },
    ];
    const out = runMetaAnalysis(studies);
    expect(out).not.toBeNull();
    expect(out!.fixed.effect).toBeGreaterThan(0.35);
    expect(out!.fixed.effect).toBeLessThan(0.55);
    expect(out!.random.pValue).toBeLessThan(0.01);
    expect(out!.iSquared).toBeGreaterThanOrEqual(0);
    expect(out!.eggerPValue).not.toBeNull();

    const loo = runLeaveOneOut(studies, "random");
    expect(loo).toHaveLength(4);
    expect(runMetaAnalysis([studies[0]])).toBeNull();
  });

  it("formats tiny p-values without ever outputting literal p = 0", () => {
    expect(formatPValue(0)).toBe("p < 0.0001");
    expect(formatPValue(0.00004)).toBe("p < 0.0001");
    expect(formatPValue(0.0005)).toBe("p < 0.001");
    expect(formatPValue(0.0423)).toBe("p = 0.042");
    expect(formatPValue(null)).toBe("—");
  });

  it("computes Hedges' g, log OR/RR (with zero-cell correction), and Fisher's z", () => {
    const g = computeHedgesG({
      mean1: 12,
      sd1: 3,
      n1: 30,
      mean2: 10,
      sd2: 3,
      n2: 30,
    });
    expect(g).not.toBeNull();
    expect(g!.effect).toBeGreaterThan(0.6);
    expect(g!.effect).toBeLessThan(0.7);
    expect(g!.standardError).toBeGreaterThan(0.2);

    const orZero = computeBinaryEffect({
      events1: 0,
      total1: 20,
      events2: 5,
      total2: 20,
      type: "or",
    });
    expect(orZero).not.toBeNull();
    expect(orZero!.effect).toBeLessThan(0);

    const rr = computeBinaryEffect({
      events1: 10,
      total1: 50,
      events2: 20,
      total2: 50,
      type: "rr",
    });
    expect(rr).not.toBeNull();
    expect(rr!.effect).toBeCloseTo(Math.log(0.5), 3);

    const z = computeFishersZ({ r: 0.5, n: 52 });
    expect(z).not.toBeNull();
    expect(z!.effect).toBeCloseTo(0.5493, 3);
    expect(z!.standardError).toBeCloseTo(1 / 7, 3);
    expect(computeFishersZ({ r: 1, n: 20 })).toBeNull();
    expect(computeFishersZ({ r: 0.3, n: 3 })).toBeNull();
  });
});
