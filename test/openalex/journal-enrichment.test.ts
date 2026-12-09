import { describe, expect, it } from "vitest";

import { journalSourceFieldPatch } from "@/lib/openalex/journal-enrichment";
import {
  findJournalSourceData,
  getJournalSourceIndex,
  type JournalSourceData,
  type JournalSourceIndex,
} from "@/lib/openalex/journal-source-data";

describe("journal source enrichment", () => {
  it("loads the bundled source datasets into an ISSN index", async () => {
    const index = await getJournalSourceIndex();
    expect(index.size).toBeGreaterThan(20_000);
    expect([...index.values()].some((record) => record.scopusStatus)).toBe(true);
    expect(index.get("28129709")?.sjrScore).toBe(0.437);
    expect(index.get("0022538X")).toMatchObject({
      printIssn: "0022-538X",
      electronicIssn: "1098-5514",
      impactFactor: 4.1,
      jcrYear: 2026,
      jcrQuartile: "Q1",
      jcrDisciplines: ["VIROLOGY"],
      jcrCategoryQuartiles: ["VIROLOGY|Q1"],
      jcrTotalCitations: 77299,
      jcrSourceUrl: "https://jcr.clarivate.com/",
      doajJournalUrl: "https://journals.asm.org/journal/jvi",
      doajKeywords: expect.stringContaining("virus-host interactions"),
      doajAcceptedLanguages: "English",
      doajLicense: "CC BY",
      doajReviewProcess: expect.stringContaining("peer review"),
      doajAverageWeeksToPublication: 10,
      doajHasApc: false,
      doajHasWaiverPolicy: true,
      doajHasOtherFees: true,
      doajPreservationServices: expect.stringContaining("LOCKSS"),
      scopusSubjectCodes: expect.arrayContaining(["2406"]),
      scopusSubjectAreas: expect.arrayContaining([
        "Life Sciences",
        "Immunology and Microbiology",
      ]),
      scimagoCategories: expect.any(Array),
      scimagoAreas: expect.any(Array),
    });
    expect(index.get("00280836")).toMatchObject({
      printIssn: "0028-0836",
      electronicIssn: "1476-4687",
      wosCategories: ["Multidisciplinary Sciences"],
      wosDataVersion: "2024-03",
    });
    expect(index.get("00280836")?.wosIndexes).toBeUndefined();
    expect(index.get("00079235")).toMatchObject({
      printIssn: "0007-9235",
      electronicIssn: "1542-4863",
      impactFactor: 685.2,
      jcrQuartile: "Q1",
    });
    expect(index.get("14710072")).toMatchObject({
      printIssn: "1471-0072",
      electronicIssn: "1471-0080",
      impactFactor: 118,
      jcrQuartile: "Q1",
    });
    expect(index.get("01406736")).toMatchObject({
      printIssn: "0140-6736",
      electronicIssn: "1474-547X",
      impactFactor: 109,
      jcrQuartile: "Q1",
    });
    expect(index.get("14657392")).toMatchObject({
      printIssn: "1465-7392",
      electronicIssn: "1476-4679",
      impactFactor: 22.7,
      jcrQuartile: "Q1",
    });
  }, 120_000);

  it("matches external records by normalized ISSN and prefers active Scopus status", () => {
    const index: JournalSourceIndex = new Map([
      [
        "20493630",
        {
          doajListed: true,
          scopusStatus: "STALE",
          scopusDataVersion: "Oct 2026",
          jcrQuartile: "Q3",
          jcrDisciplines: ["MICROBIOLOGY"],
          jcrCategoryQuartiles: ["MICROBIOLOGY|Q3"],
        },
      ],
      [
        "12345679",
        {
          scopusStatus: "VERIFIED",
          scopusDataVersion: "Oct 2026",
          jcrQuartile: "Q1",
          jcrDisciplines: ["VIROLOGY"],
          jcrCategoryQuartiles: ["VIROLOGY|Q1"],
        },
      ],
    ]);

    expect(
      findJournalSourceData(index, ["2049-3630", "1234-5679"]),
    ).toMatchObject({
      doajListed: true,
      scopusStatus: "VERIFIED",
      jcrQuartile: "Q1",
      jcrDisciplines: ["MICROBIOLOGY", "VIROLOGY"],
      jcrCategoryQuartiles: ["MICROBIOLOGY|Q3", "VIROLOGY|Q1"],
    });
  });

  it("maps source metrics while preserving already curated journal values", () => {
    const sourceData: JournalSourceData = {
      printIssn: "2049-3630",
      electronicIssn: "2049-3631",
      impactFactor: 4.1,
      jcrYear: 2026,
      jcrQuartile: "Q1" as const,
      jcrDisciplines: ["VIROLOGY"],
      jcrCategoryQuartiles: ["VIROLOGY|Q1"],
      jcrTotalCitations: 77299,
      jcrSourceUrl: "https://jcr.clarivate.com/",
      doajListed: true as const,
      doajSubjects: "Health Sciences; Medicine",
      doajDataVersion: "2026-11-04",
      aimsScopeUrl: "https://journal.example/aims",
      doajJournalUrl: "https://journal.example",
      doajKeywords: "health; medicine",
      doajAcceptedLanguages: "English, French",
      doajLicense: "CC BY",
      doajLicenseTermsUrl: "https://journal.example/license",
      doajReviewProcess: "Single anonymous peer review",
      doajReviewProcessUrl: "https://journal.example/review",
      doajHasPlagiarismScreening: true,
      doajEditorialBoardUrl: "https://journal.example/board",
      doajAuthorInstructionsUrl: "https://journal.example/submissions",
      doajAverageWeeksToPublication: 8,
      doajHasApc: false,
      doajApcAmount: "No",
      doajApcInformationUrl: "https://journal.example/apc",
      doajHasWaiverPolicy: true,
      doajWaiverPolicyUrl: "https://journal.example/waivers",
      doajHasOtherFees: false,
      doajOtherFeesInformationUrl: "https://journal.example/fees",
      doajPreservationServices: "LOCKSS",
      scopusStatus: "VERIFIED" as const,
      scopusSourceUrl: "https://www.scopus.com/sourceid/123",
      scopusDataVersion: "Oct 2026",
      scopusCoverage: "2011-2026",
      scopusDiscontinuedTitles: "Former title",
      scopusLanguages: "ENG",
      scopusOpenAccessStatus: "Gold",
      scopusSubjectCodes: ["2301", "1101"],
      scopusSubjectAreas: ["Life Sciences"],
      abdcRanking: "A_STAR" as const,
      abdcYear: 2025,
      abdcJournalStartYear: 2001,
      abdcFieldOfResearch: "1503",
      sjrScore: 2.4,
      sjrQuartile: "Q1" as const,
      sjrYear: 2025,
      sjrSourceUrl: "https://www.scimagojr.com/journalsearch.php?q=123&tip=sid",
      scimagoHIndex: 75,
      scimagoOpenAccess: true,
      scimagoOpenAccessDiamond: false,
      scimagoCategories: ["Virology", "Infectious Diseases"],
      scimagoAreas: ["Medicine"],
      wosIndexes: ["SSCI", "ESCI"],
      wosCategories: ["Multidisciplinary Sciences"],
      wosDataVersion: "2024-03",
    };

    expect(journalSourceFieldPatch(sourceData)).toMatchObject({
      printIssn: "2049-3630",
      electronicIssn: "2049-3631",
      jcrImpactFactor: 4.1,
      jcrYear: 2026,
      jcrQuartile: "Q1",
      jcrDisciplines: ["VIROLOGY"],
      jcrCategoryQuartiles: ["VIROLOGY|Q1"],
      jcrTotalCitations: 77299,
      jcrSourceUrl: "https://jcr.clarivate.com/",
      openAlexDoajListed: true,
      subjectArea: "Health Sciences",
      aboutSourceUrl: "https://journal.example/aims",
      doajDataVersion: "2026-11-04",
      doajJournalUrl: "https://journal.example",
      doajSubjects: "Health Sciences; Medicine",
      doajKeywords: "health; medicine",
      doajAcceptedLanguages: "English, French",
      doajLicense: "CC BY",
      doajLicenseTermsUrl: "https://journal.example/license",
      doajReviewProcess: "Single anonymous peer review",
      doajReviewProcessUrl: "https://journal.example/review",
      doajHasPlagiarismScreening: true,
      doajEditorialBoardUrl: "https://journal.example/board",
      doajAuthorInstructionsUrl: "https://journal.example/submissions",
      doajAverageWeeksToPublication: 8,
      doajHasApc: false,
      doajApcAmount: "No",
      doajApcInformationUrl: "https://journal.example/apc",
      doajHasWaiverPolicy: true,
      doajWaiverPolicyUrl: "https://journal.example/waivers",
      doajHasOtherFees: false,
      doajOtherFeesInformationUrl: "https://journal.example/fees",
      doajPreservationServices: "LOCKSS",
      scopusIndexStatus: "VERIFIED",
      scopusDataVersion: "Oct 2026",
      scopusSourceUrl: "https://www.scopus.com/sourceid/123",
      scopusCoverage: "2011-2026",
      scopusDiscontinuedTitles: "Former title",
      scopusLanguages: "ENG",
      scopusOpenAccessStatus: "Gold",
      scopusSubjectCodes: ["2301", "1101"],
      scopusSubjectAreas: ["Life Sciences"],
      abdcRanking: "A_STAR",
      abdcYear: 2025,
      abdcJournalStartYear: 2001,
      abdcFieldOfResearch: "1503",
      sjrScore: 2.4,
      sjrQuartile: "Q1",
      sjrYear: 2025,
      sjrSourceUrl: "https://www.scimagojr.com/journalsearch.php?q=123&tip=sid",
      scimagoHIndex: 75,
      scimagoOpenAccess: true,
      scimagoOpenAccessDiamond: false,
      scimagoCategories: ["Virology", "Infectious Diseases"],
      scimagoAreas: ["Medicine"],
      wosIndexStatus: "VERIFIED",
      wosIndexes: ["SSCI", "ESCI"],
      wosIndex: "SSCI",
      wosCategories: ["Multidisciplinary Sciences"],
      wosDataVersion: "2024-03",
      wosSourceUrl: "https://mjl.clarivate.com/",
      wosCheckedAt: expect.any(Date),
    });

    expect(
      journalSourceFieldPatch(sourceData, {
        openAlexDoajListed: true,
        aboutSourceUrl: "https://curated.example/scope",
        subjectArea: "Curated area",
        scopusIndexStatus: "VERIFIED",
        abdcIndexStatus: "VERIFIED",
        sjrScore: 8.1,
        sjrQuartile: "Q2",
        sjrSourceUrl: null,
        doajLicense: "CC BY-NC",
        doajHasApc: true,
        printIssn: "2049-3632",
        electronicIssn: "2049-3633",
        jcrImpactFactor: 9.2,
        jcrYear: 2025,
        jcrQuartile: "Q3",
        jcrDisciplines: ["Curated discipline"],
        jcrCategoryQuartiles: ["Curated discipline|Q3"],
        jcrTotalCitations: 1,
        jcrSourceUrl: "https://curated.example/jcr",
        scopusCoverage: "1990-2020",
        scopusSubjectCodes: ["9999"],
        abdcFieldOfResearch: "1501",
        scimagoHIndex: 120,
        scimagoOpenAccess: false,
        scimagoCategories: ["Curated category"],
        wosIndexStatus: "VERIFIED",
        wosDataVersion: "2024-03",
      }),
    ).not.toMatchObject({
      aboutSourceUrl: "https://journal.example/aims",
      subjectArea: "Health Sciences",
      scopusIndexStatus: "VERIFIED",
      abdcRanking: "A_STAR",
      sjrScore: 2.4,
      sjrQuartile: "Q1",
      doajLicense: "CC BY",
      doajHasApc: false,
      printIssn: "2049-3630",
      electronicIssn: "2049-3631",
      jcrImpactFactor: 4.1,
      jcrYear: 2026,
      jcrQuartile: "Q1",
      jcrDisciplines: ["VIROLOGY"],
      jcrCategoryQuartiles: ["VIROLOGY|Q1"],
      jcrTotalCitations: 77299,
      scopusCoverage: "2011-2026",
      scopusSubjectCodes: ["2301", "1101"],
      abdcFieldOfResearch: "1503",
      scimagoHIndex: 75,
      scimagoOpenAccess: true,
      scimagoCategories: ["Virology", "Infectious Diseases"],
      wosIndex: "SSCI",
      wosCategories: ["Multidisciplinary Sciences"],
    });

    expect(
      journalSourceFieldPatch(sourceData, {
        openAlexDoajListed: true,
        aboutSourceUrl: null,
        subjectArea: "Health Sciences",
        scopusIndexStatus: "VERIFIED",
        abdcIndexStatus: "VERIFIED",
        sjrScore: 1301,
        sjrQuartile: "Q1",
        sjrSourceUrl:
          "https://www.scimagojr.com/journalsearch.php?q=20250&tip=sid",
      }),
    ).toMatchObject({
      sjrScore: 2.4,
      sjrYear: 2025,
    });
  });

  it("marks Web of Science membership and refreshes a newer snapshot", () => {
    const sourceData: JournalSourceData = {
      wosCategories: ["History"],
      wosIndexes: ["ESCI"],
      wosDataVersion: "2024-03",
    };
    const existing = {
      openAlexDoajListed: false,
      aboutSourceUrl: null,
      subjectArea: null,
      scopusIndexStatus: "UNKNOWN",
      abdcIndexStatus: "UNKNOWN",
      sjrScore: null,
      sjrQuartile: "NONE",
      sjrSourceUrl: null,
    };

    expect(journalSourceFieldPatch(sourceData)).toMatchObject({
      wosIndexStatus: "VERIFIED",
      wosIndex: "ESCI",
      wosIndexes: ["ESCI"],
      wosCategories: ["History"],
      wosDataVersion: "2024-03",
      wosSourceUrl: "https://mjl.clarivate.com/",
      wosCheckedAt: expect.any(Date),
    });
    expect(
      journalSourceFieldPatch({ wosIndexes: ["ESCI", "SCIE", "SSCI"] }),
    ).toMatchObject({ wosIndex: "SCIE" });
    expect(
      journalSourceFieldPatch(sourceData, {
        ...existing,
        wosIndexStatus: "VERIFIED",
        wosDataVersion: "2023-01",
      }),
    ).toMatchObject({ wosDataVersion: "2024-03", wosIndex: "ESCI" });
    expect(
      journalSourceFieldPatch(sourceData, {
        ...existing,
        wosIndexStatus: "VERIFIED",
        wosDataVersion: "2024-03",
      }),
    ).not.toHaveProperty("wosIndexStatus");
  });
});
