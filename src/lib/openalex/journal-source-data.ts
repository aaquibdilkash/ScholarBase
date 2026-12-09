import { createReadStream } from "node:fs";
import { readdir } from "node:fs/promises";
import { join } from "node:path";

import ExcelJS from "exceljs";

import { normalizeIssn } from "@/lib/journal-identifiers";
import { formatIssn } from "@/lib/publishing/identifiers";
import { validateExternalUrl } from "@/lib/external-url";

export type JournalSourceData = {
  printIssn?: string;
  electronicIssn?: string;
  doajListed?: true;
  doajSubjects?: string;
  doajDataVersion?: string;
  doajJournalUrl?: string;
  doajKeywords?: string;
  doajAcceptedLanguages?: string;
  doajLicense?: string;
  doajLicenseTermsUrl?: string;
  doajReviewProcess?: string;
  doajReviewProcessUrl?: string;
  doajHasPlagiarismScreening?: boolean;
  doajEditorialBoardUrl?: string;
  doajAuthorInstructionsUrl?: string;
  doajAverageWeeksToPublication?: number;
  doajHasApc?: boolean;
  doajApcAmount?: string;
  doajApcInformationUrl?: string;
  doajHasWaiverPolicy?: boolean;
  doajWaiverPolicyUrl?: string;
  doajHasOtherFees?: boolean;
  doajOtherFeesInformationUrl?: string;
  doajPreservationServices?: string;
  impactFactor?: number;
  jcrYear?: number;
  jcrQuartile?: "Q1" | "Q2" | "Q3" | "Q4";
  jcrDisciplines?: string[];
  jcrCategoryQuartiles?: string[];
  jcrTotalCitations?: number;
  jcrSourceUrl?: string;
  aimsScopeUrl?: string;
  scopusStatus?: "VERIFIED" | "STALE";
  scopusSourceUrl?: string;
  scopusDataVersion?: string;
  scopusCoverage?: string;
  scopusDiscontinuedTitles?: string;
  scopusLanguages?: string;
  scopusOpenAccessStatus?: string;
  scopusSubjectCodes?: string[];
  scopusSubjectAreas?: string[];
  abdcRanking?: "A_STAR" | "A" | "B" | "C";
  abdcYear?: number;
  abdcJournalStartYear?: number;
  abdcFieldOfResearch?: string;
  sjrScore?: number;
  sjrQuartile?: "Q1" | "Q2" | "Q3" | "Q4";
  sjrYear?: number;
  sjrSourceUrl?: string;
  scimagoHIndex?: number;
  scimagoOpenAccess?: boolean;
  scimagoOpenAccessDiamond?: boolean;
  scimagoCategories?: string[];
  scimagoAreas?: string[];
  wosIndexes?: Array<"SCIE" | "SSCI" | "AHCI" | "ESCI">;
  wosCategories?: string[];
  wosDataVersion?: string;
};

export type JournalSourceIndex = Map<string, JournalSourceData>;

const DATA_FILE_PATTERNS = {
  abdc: /^ABDC-JQL-.*\.xlsx$/i,
  doaj: /^doaj_journalcsv_.*\.csv$/i,
  scopus: /^ext_list_.*\.xlsx$/i,
  scimago: /^scimagojr.*\.csv$/i,
  jcr: /^JCR_Journal_20\d{2}\.xlsx$/i,
  wos: /^wos-core_masterlistJournals-.*\.csv$/i,
} as const;

function findSingleFile(
  files: string[],
  pattern: RegExp,
  label: string,
): string {
  const matches = files.filter((file) => pattern.test(file));
  if (matches.length !== 1) {
    throw new Error(
      `Expected exactly one ${label} file in data/, found ${matches.length}`,
    );
  }
  return matches[0];
}

function cellText(row: ExcelJS.Row, column: number): string {
  return row.getCell(column).text.trim();
}

function headerColumns(row: ExcelJS.Row): Map<string, number> {
  const headers = new Map<string, number>();
  row.eachCell({ includeEmpty: false }, (cell, column) => {
    const label = cell.text.replace(/^\uFEFF/, "").trim();
    if (label) headers.set(label, column);
  });
  return headers;
}

function column(
  headers: Map<string, number>,
  label: string,
): number | undefined {
  return headers.get(label);
}

function headerColumnsFromValues(values: string[]): Map<string, number> {
  const headers = new Map<string, number>();
  values.forEach((value, index) => {
    const label = value.replace(/^\uFEFF/, "").trim();
    if (label) headers.set(label, index + 1);
  });
  return headers;
}

function rowText(row: string[], columnNumber: number): string {
  return (row[columnNumber - 1] ?? "").trim();
}

async function* readDelimitedRows(
  filePath: string,
  delimiter: string,
): AsyncGenerator<string[]> {
  const stream = createReadStream(filePath, { encoding: "utf8" });
  let field = "";
  let row: string[] = [];
  let inQuotes = false;
  let carry = "";
  let skipNextLineFeed = false;

  for await (const chunk of stream) {
    const input = carry + chunk;
    carry = "";

    for (let index = 0; index < input.length; index += 1) {
      const character = input[index];
      if (skipNextLineFeed) {
        skipNextLineFeed = false;
        if (character === "\n") continue;
      }

      if (inQuotes && character === '"') {
        const next = input[index + 1];
        if (next === undefined) {
          carry = character;
          break;
        }
        if (next === '"') {
          field += '"';
          index += 1;
        } else if (
          next === delimiter ||
          next === "\n" ||
          next === "\r"
        ) {
          inQuotes = false;
        } else {
          // Some downloaded lists contain unescaped quotes inside quoted cells.
          field += character;
        }
        continue;
      }

      if (!inQuotes && character === '"' && field.trim() === "") {
        inQuotes = true;
      } else if (!inQuotes && character === delimiter) {
        row.push(field);
        field = "";
      } else if (!inQuotes && (character === "\n" || character === "\r")) {
        row.push(field);
        yield row;
        row = [];
        field = "";
        if (character === "\r") skipNextLineFeed = true;
      } else {
        field += character;
      }
    }
  }

  if (carry && inQuotes) inQuotes = false;
  if (inQuotes) throw new Error(`Unterminated quoted field in ${filePath}`);
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    yield row;
  }
}

function numberValue(value: string): number | undefined {
  const parsed = Number(value.trim().replace(",", "."));
  return Number.isFinite(parsed) ? parsed : undefined;
}

function integerValue(value: string): number | undefined {
  const parsed = numberValue(value);
  return parsed !== undefined && Number.isInteger(parsed) && parsed >= 0
    ? parsed
    : undefined;
}

function yesNoValue(value: string): boolean | undefined {
  const normalized = value.trim().toLowerCase();
  if (normalized === "yes") return true;
  if (normalized === "no") return false;
  return undefined;
}

function splitValues(value: string): string[] {
  return [...new Set(value.split(/[;,|]/).map((part) => part.trim()).filter(Boolean))];
}

function firstValidIssn(value: string): string | undefined {
  for (const candidate of value.split(/[;,|]/)) {
    const normalized = normalizeIssn(candidate);
    if (normalized) return formatIssn(normalized);
  }
  return undefined;
}

function issnIdentifiers(value: string): string[] {
  return value
    .split(/[;,|]/)
    .map((candidate) => normalizeIssn(candidate))
    .filter((issn): issn is string => issn !== null);
}

function safeSourceUrl(value: string): string | undefined {
  if (!value) return undefined;
  try {
    return validateExternalUrl(value, "Journal source URL", 2048) ?? undefined;
  } catch {
    return undefined;
  }
}

function yearInFilename(file: string): number | undefined {
  const match = file.match(/(?:^|[^0-9])(20\d{2})(?:[^0-9]|$)/);
  return match ? Number(match[1]) : undefined;
}

function scopusVersionInFilename(file: string): string | undefined {
  const match = file.match(/ext_list_([A-Za-z]{3})_(20\d{2})/i);
  return match ? `${match[1]} ${match[2]}` : undefined;
}

function bestJcrQuartile(
  first: JournalSourceData["jcrQuartile"],
  second: JournalSourceData["jcrQuartile"],
): JournalSourceData["jcrQuartile"] {
  if (!first) return second;
  if (!second) return first;
  return Number(first.slice(1)) <= Number(second.slice(1)) ? first : second;
}

function addRecord(
  index: JournalSourceIndex,
  identifiers: Array<string | null | undefined>,
  patch: JournalSourceData,
): void {
  for (const identifier of new Set(identifiers)) {
    const issn = normalizeIssn(identifier);
    if (!issn) continue;

    const current = index.get(issn) ?? {};
    const merged = { ...current, ...patch };
    if (patch.jcrDisciplines) {
      merged.jcrDisciplines = [
        ...new Set([
          ...(current.jcrDisciplines ?? []),
          ...patch.jcrDisciplines,
        ]),
      ];
    }
    if (patch.jcrCategoryQuartiles) {
      merged.jcrCategoryQuartiles = [
        ...new Set([
          ...(current.jcrCategoryQuartiles ?? []),
          ...patch.jcrCategoryQuartiles,
        ]),
      ];
    }
    if (patch.wosCategories) {
      merged.wosCategories = [
        ...new Set([
          ...(current.wosCategories ?? []),
          ...patch.wosCategories,
        ]),
      ];
    }
    if (patch.wosIndexes) {
      merged.wosIndexes = [
        ...new Set([...(current.wosIndexes ?? []), ...patch.wosIndexes]),
      ];
    }
    if (current.jcrQuartile && patch.jcrQuartile) {
      merged.jcrQuartile = bestJcrQuartile(
        current.jcrQuartile,
        patch.jcrQuartile,
      );
    }
    if (
      current.scopusStatus === "VERIFIED" &&
      patch.scopusStatus === "STALE"
    ) {
      merged.scopusStatus = "VERIFIED";
      merged.scopusSourceUrl = current.scopusSourceUrl;
      merged.scopusDataVersion = current.scopusDataVersion;
    }
    index.set(issn, merged);
  }
}

async function loadAbdc(
  filePath: string,
  index: JournalSourceIndex,
): Promise<void> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(filePath);
  const worksheet = workbook.getWorksheet("2025 JQL");
  if (!worksheet) throw new Error("ABDC workbook is missing the 2025 JQL sheet");

  const headers = headerColumns(worksheet.getRow(8));
  const titleColumn = column(headers, "Journal Title");
  const printIssnColumn = column(headers, "ISSN");
  const onlineIssnColumn = column(headers, "ISSNOnline");
  const rankingColumn = column(headers, "2025 rating");
  const inceptionYearColumn = column(headers, "Year Inception");
  const fieldOfResearchColumn = column(headers, "FoR");
  if (
    !titleColumn ||
    !printIssnColumn ||
    !onlineIssnColumn ||
    !rankingColumn
  ) {
    throw new Error("ABDC 2025 sheet has an unexpected column layout");
  }

  for (let rowNumber = 9; rowNumber <= worksheet.rowCount; rowNumber += 1) {
    const row = worksheet.getRow(rowNumber);
    if (!cellText(row, titleColumn)) continue;
    const rating = cellText(row, rankingColumn).replace(/\s+/g, "");
    const abdcRanking =
      rating === "A*"
        ? "A_STAR"
        : rating === "A" || rating === "B" || rating === "C"
          ? rating
          : undefined;
    if (!abdcRanking) continue;
    addRecord(
      index,
      [cellText(row, printIssnColumn), cellText(row, onlineIssnColumn)],
      {
        abdcRanking,
        abdcYear: 2025,
        ...(inceptionYearColumn
          ? {
              abdcJournalStartYear:
                integerValue(cellText(row, inceptionYearColumn)),
            }
          : {}),
        ...(fieldOfResearchColumn
          ? {
              abdcFieldOfResearch:
                cellText(row, fieldOfResearchColumn) || undefined,
            }
          : {}),
      },
    );
  }
}

async function loadJcr(
  filePath: string,
  filename: string,
  index: JournalSourceIndex,
): Promise<void> {
  const year = yearInFilename(filename);
  if (!year) throw new Error("JCR filename must include its reporting year");

  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(filePath);
  const worksheet = workbook.getWorksheet("JCR_Journal Res");
  if (!worksheet) throw new Error("JCR workbook is missing its journal sheet");

  const headers = headerColumns(worksheet.getRow(1));
  const titleColumn = 1;
  const printIssnColumn = column(headers, "ISSN");
  const electronicIssnColumn = column(headers, "EISSN");
  const disciplineColumn = column(headers, "Disciplines");
  const citationsColumn = column(headers, "Total citations");
  const impactFactorColumn = column(headers, "Impact Factor");
  const quartileColumn =
    column(headers, "Quartile") ?? column(headers, "Qaurtile");
  if (
    !printIssnColumn ||
    !electronicIssnColumn ||
    !disciplineColumn ||
    !citationsColumn ||
    !impactFactorColumn ||
    !quartileColumn
  ) {
    throw new Error("JCR workbook has an unexpected column layout");
  }

  const sourceUrl = "https://jcr.clarivate.com/";
  for (let rowNumber = 2; rowNumber <= worksheet.rowCount; rowNumber += 1) {
    const row = worksheet.getRow(rowNumber);
    if (!cellText(row, titleColumn)) continue;
    const printIssnValue = cellText(row, printIssnColumn);
    const electronicIssnValue = cellText(row, electronicIssnColumn);
    const impactFactorValue = numberValue(
      cellText(row, impactFactorColumn).replace(/,/g, ""),
    );
    const citationsValue = integerValue(
      cellText(row, citationsColumn).replace(/,/g, ""),
    );
    const rawQuartile = cellText(row, quartileColumn).toUpperCase();
    const jcrQuartile =
      rawQuartile === "Q1" ||
      rawQuartile === "Q2" ||
      rawQuartile === "Q3" ||
      rawQuartile === "Q4"
        ? rawQuartile
        : undefined;
    const discipline = cellText(row, disciplineColumn).slice(0, 256);
    const printIssn = firstValidIssn(printIssnValue);
    const electronicIssn = firstValidIssn(electronicIssnValue);
    addRecord(
      index,
      [
        ...issnIdentifiers(printIssnValue),
        ...issnIdentifiers(electronicIssnValue),
      ],
      {
        ...(printIssn ? { printIssn } : {}),
        ...(electronicIssn ? { electronicIssn } : {}),
        ...(impactFactorValue !== undefined && impactFactorValue <= 1000
          ? { impactFactor: impactFactorValue }
          : {}),
        ...(jcrQuartile ? { jcrQuartile } : {}),
        ...(discipline ? { jcrDisciplines: [discipline] } : {}),
        ...(discipline && jcrQuartile
          ? { jcrCategoryQuartiles: [`${discipline}|${jcrQuartile}`] }
          : {}),
        ...(citationsValue !== undefined
          ? { jcrTotalCitations: citationsValue }
          : {}),
        jcrYear: year,
        jcrSourceUrl: sourceUrl,
      },
    );
  }
}

const WOS_INDEX_VALUES = ["SCIE", "SSCI", "AHCI", "ESCI"] as const;
type WosIndexValue = (typeof WOS_INDEX_VALUES)[number];

function wosIndexValues(value: string): WosIndexValue[] {
  return splitValues(value.toUpperCase()).filter((token): token is WosIndexValue =>
    (WOS_INDEX_VALUES as readonly string[]).includes(token),
  );
}

async function loadWos(
  filePath: string,
  filename: string,
  index: JournalSourceIndex,
): Promise<void> {
  const rows = readDelimitedRows(filePath, ",");
  const header = await rows.next();
  if (header.done) throw new Error("Web of Science CSV is empty");
  const headers = headerColumnsFromValues(header.value);
  const printIssnColumn = column(headers, "ISSN");
  const onlineIssnColumn = column(headers, "eISSN");
  const categoriesColumn = column(headers, "Web of Science Categories");
  const indexesColumn = column(headers, "Web of Science Index");
  if (!printIssnColumn || !onlineIssnColumn || !categoriesColumn) {
    throw new Error("Web of Science CSV has an unexpected column layout");
  }
  const dataVersion = filename.match(/(\d{4}-\d{2})/)?.[1];

  for await (const row of rows) {
    const printIssn = firstValidIssn(rowText(row, printIssnColumn));
    const electronicIssn = firstValidIssn(rowText(row, onlineIssnColumn));
    const categories = [
      ...new Set(
        rowText(row, categoriesColumn)
          .split("|")
          .map((category) => category.trim())
          .filter(Boolean),
      ),
    ];
    const indexes = indexesColumn ? wosIndexValues(rowText(row, indexesColumn)) : [];

    addRecord(
      index,
      [
        ...issnIdentifiers(rowText(row, printIssnColumn)),
        ...issnIdentifiers(rowText(row, onlineIssnColumn)),
      ],
      {
        ...(printIssn ? { printIssn } : {}),
        ...(electronicIssn ? { electronicIssn } : {}),
        ...(categories.length > 0 ? { wosCategories: categories } : {}),
        ...(indexes.length > 0 ? { wosIndexes: indexes } : {}),
        ...(dataVersion ? { wosDataVersion: dataVersion } : {}),
      },
    );
  }
}

async function loadScopus(
  filePath: string,
  filename: string,
  index: JournalSourceIndex,
): Promise<void> {
  const version = scopusVersionInFilename(filename);
  if (!version) throw new Error("Scopus filename must include month and year");

  const workbook = new ExcelJS.stream.xlsx.WorkbookReader(filePath, {
    hyperlinks: "ignore",
    sharedStrings: "cache",
    styles: "ignore",
    worksheets: "emit",
  });

  let foundSourceSheet = false;
  for await (const worksheet of workbook) {
    const worksheetName: unknown = Reflect.get(worksheet, "name");
    if (
      typeof worksheetName !== "string" ||
      !worksheetName.startsWith("Scopus Sources")
    ) {
      continue;
    }
    foundSourceSheet = true;
    let headers: Map<string, number> | undefined;
    let subjectColumns: Array<{ column: number; subject: string }> = [];

    for await (const row of worksheet) {
      if (!headers) {
        headers = headerColumns(row);
        subjectColumns = [...headers.entries()]
          .flatMap(([label, columnNumber]) => {
            const normalizedLabel = label.replace(/\s+/g, " ").trim();
            const isSubjectColumn =
              normalizedLabel.startsWith("Top level:") ||
              /^\d{4}\s/.test(normalizedLabel);
            return isSubjectColumn
              ? [{ column: columnNumber, subject: normalizedLabel.replace(/^Top level:\s*/, "") }]
              : [];
          });
        continue;
      }

      const sourceTypeColumn = column(headers, "Source Type");
      const titleColumn = column(headers, "Source Title");
      const issnColumn = column(headers, "ISSN");
      const eissnColumn = column(headers, "EISSN");
      const statusColumn = column(headers, "Active or Inactive");
      const recordIdColumn = column(headers, "Sourcerecord ID");
      const coverageColumn = column(headers, "Coverage");
      const discontinuedTitlesColumn = column(
        headers,
        "Titles Discontinued by Scopus",
      );
      const languagesColumn = column(
        headers,
        "Article Language in Source (Three-Letter ISO Language Codes)",
      );
      const openAccessColumn = column(headers, "Open Access Status");
      const subjectCodesColumn = column(
        headers,
        "All Science Journal Classification Codes (ASJC)",
      );
      if (
        !sourceTypeColumn ||
        !titleColumn ||
        !issnColumn ||
        !eissnColumn ||
        !statusColumn ||
        !recordIdColumn
      ) {
        throw new Error("Scopus source sheet has an unexpected column layout");
      }

      if (cellText(row, sourceTypeColumn) !== "Journal") continue;
      const title = cellText(row, titleColumn);
      const status = cellText(row, statusColumn);
      const recordId = cellText(row, recordIdColumn);
      if (
        !title ||
        !/^\d+$/.test(recordId) ||
        !["Active", "Inactive"].includes(status)
      ) {
        continue;
      }

      const subjectAreas = subjectColumns
        .map(({ column: subjectColumn }) => cellText(row, subjectColumn))
        .filter(Boolean);
      const subjectCodes = subjectCodesColumn
        ? splitValues(cellText(row, subjectCodesColumn))
        : [];
      const printIssn = firstValidIssn(cellText(row, issnColumn));
      const electronicIssn = firstValidIssn(cellText(row, eissnColumn));
      addRecord(
        index,
        [
          ...issnIdentifiers(cellText(row, issnColumn)),
          ...issnIdentifiers(cellText(row, eissnColumn)),
        ],
        {
          ...(printIssn ? { printIssn } : {}),
          ...(electronicIssn ? { electronicIssn } : {}),
          scopusStatus: status === "Active" ? "VERIFIED" : "STALE",
          scopusSourceUrl: `https://www.scopus.com/sourceid/${encodeURIComponent(recordId)}`,
          scopusDataVersion: version,
          ...(coverageColumn && cellText(row, coverageColumn)
            ? { scopusCoverage: cellText(row, coverageColumn) }
            : {}),
          ...(discontinuedTitlesColumn &&
          cellText(row, discontinuedTitlesColumn)
            ? {
                scopusDiscontinuedTitles: cellText(
                  row,
                  discontinuedTitlesColumn,
                ),
              }
            : {}),
          ...(languagesColumn && cellText(row, languagesColumn)
            ? { scopusLanguages: cellText(row, languagesColumn) }
            : {}),
          ...(openAccessColumn && cellText(row, openAccessColumn)
            ? { scopusOpenAccessStatus: cellText(row, openAccessColumn) }
            : {}),
          ...(subjectCodes.length > 0 ? { scopusSubjectCodes: subjectCodes } : {}),
          ...(subjectAreas.length > 0
            ? { scopusSubjectAreas: [...new Set(subjectAreas)] }
            : {}),
        },
      );
    }
  }

  if (!foundSourceSheet) {
    throw new Error("Scopus workbook is missing its source-title sheet");
  }
}

async function loadDoaj(
  filePath: string,
  filename: string,
  index: JournalSourceIndex,
): Promise<void> {
  const rows = readDelimitedRows(filePath, ",");
  const header = await rows.next();
  if (header.done) throw new Error("DOAJ CSV is empty");
  const headers = headerColumnsFromValues(header.value);
  const titleColumn = column(headers, "Journal title");
  const printIssnColumn = column(headers, "Journal ISSN (print version)");
  const onlineIssnColumn = column(headers, "Journal EISSN (online version)");
  const subjectsColumn = column(headers, "Subjects");
  const aimsScopeColumn = column(headers, "URL for journal's aims & scope");
  const dataVersion = filename.match(/(\d{4})(\d{2})(\d{2})/)?.slice(1).join("-");
  if (
    !titleColumn ||
    !printIssnColumn ||
    !onlineIssnColumn ||
    !subjectsColumn ||
    !aimsScopeColumn
  ) {
    throw new Error("DOAJ CSV has an unexpected column layout");
  }

  let invalidUrls = 0;
  const optionalColumns = {
    website: column(headers, "Journal URL"),
    keywords: column(headers, "Keywords"),
    languages: column(headers, "Languages in which the journal accepts manuscripts"),
    license: column(headers, "Journal license"),
    licenseTermsUrl: column(headers, "URL for license terms"),
    reviewProcess: column(headers, "Review process"),
    reviewProcessUrl: column(headers, "Review process information URL"),
    plagiarismPolicy: column(headers, "Journal plagiarism screening policy"),
    editorialBoardUrl: column(headers, "URL for the Editorial Board page"),
    authorInstructionsUrl: column(headers, "URL for journal's instructions for authors"),
    averageWeeks: column(
      headers,
      "Average number of weeks between article submission and publication",
    ),
    apc: column(headers, "APC"),
    apcUrl: column(headers, "APC information URL"),
    apcAmount: column(headers, "APC amount"),
    waiverPolicy: column(headers, "Journal waiver policy (for developing country authors etc)"),
    waiverPolicyUrl: column(headers, "Waiver policy information URL"),
    otherFees: column(headers, "Has other fees"),
    otherFeesUrl: column(headers, "Other fees information URL"),
    preservation: column(headers, "Preservation Services"),
  };
  const externalUrlColumns = [
    optionalColumns.website,
    optionalColumns.licenseTermsUrl,
    optionalColumns.reviewProcessUrl,
    optionalColumns.editorialBoardUrl,
    optionalColumns.authorInstructionsUrl,
    optionalColumns.apcUrl,
    optionalColumns.waiverPolicyUrl,
    optionalColumns.otherFeesUrl,
    aimsScopeColumn,
  ];

  for await (const row of rows) {
    if (!rowText(row, titleColumn)) continue;
    const subjects = rowText(row, subjectsColumn);
    const urls = externalUrlColumns.map((columnNumber) => {
      if (!columnNumber) return undefined;
      const rawUrl = rowText(row, columnNumber);
      const safeUrl = safeSourceUrl(rawUrl);
      if (rawUrl && !safeUrl) invalidUrls += 1;
      return safeUrl;
    });
    const [
      doajJournalUrl,
      doajLicenseTermsUrl,
      doajReviewProcessUrl,
      doajEditorialBoardUrl,
      doajAuthorInstructionsUrl,
      doajApcInformationUrl,
      doajWaiverPolicyUrl,
      doajOtherFeesInformationUrl,
      aimsScopeUrl,
    ] = urls;
    const optionalValue = (columnNumber: number | undefined) =>
      columnNumber ? rowText(row, columnNumber) || undefined : undefined;
    const averageWeeks = optionalColumns.averageWeeks
      ? integerValue(rowText(row, optionalColumns.averageWeeks))
      : undefined;
    const hasPlagiarismScreening = optionalColumns.plagiarismPolicy
      ? yesNoValue(rowText(row, optionalColumns.plagiarismPolicy))
      : undefined;
    const hasApc = optionalColumns.apc
      ? yesNoValue(rowText(row, optionalColumns.apc))
      : undefined;
    const hasWaiverPolicy = optionalColumns.waiverPolicy
      ? yesNoValue(rowText(row, optionalColumns.waiverPolicy))
      : undefined;
    const hasOtherFees = optionalColumns.otherFees
      ? yesNoValue(rowText(row, optionalColumns.otherFees))
      : undefined;
    const printIssn = firstValidIssn(rowText(row, printIssnColumn));
    const electronicIssn = firstValidIssn(rowText(row, onlineIssnColumn));

    addRecord(
      index,
      [
        ...issnIdentifiers(rowText(row, printIssnColumn)),
        ...issnIdentifiers(rowText(row, onlineIssnColumn)),
      ],
      {
        doajListed: true,
        ...(printIssn ? { printIssn } : {}),
        ...(electronicIssn ? { electronicIssn } : {}),
        ...(dataVersion ? { doajDataVersion: dataVersion } : {}),
        ...(doajJournalUrl ? { doajJournalUrl } : {}),
        ...(subjects ? { doajSubjects: subjects.slice(0, 2048) } : {}),
        ...(optionalValue(optionalColumns.keywords)
          ? { doajKeywords: optionalValue(optionalColumns.keywords)?.slice(0, 2048) }
          : {}),
        ...(optionalValue(optionalColumns.languages)
          ? {
              doajAcceptedLanguages:
                optionalValue(optionalColumns.languages)?.slice(0, 512),
            }
          : {}),
        ...(optionalValue(optionalColumns.license)
          ? { doajLicense: optionalValue(optionalColumns.license)?.slice(0, 512) }
          : {}),
        ...(doajLicenseTermsUrl ? { doajLicenseTermsUrl } : {}),
        ...(optionalValue(optionalColumns.reviewProcess)
          ? {
              doajReviewProcess:
                optionalValue(optionalColumns.reviewProcess)?.slice(0, 1024),
            }
          : {}),
        ...(doajReviewProcessUrl ? { doajReviewProcessUrl } : {}),
        ...(hasPlagiarismScreening !== undefined
          ? { doajHasPlagiarismScreening: hasPlagiarismScreening }
          : {}),
        ...(doajEditorialBoardUrl ? { doajEditorialBoardUrl } : {}),
        ...(doajAuthorInstructionsUrl ? { doajAuthorInstructionsUrl } : {}),
        ...(averageWeeks !== undefined
          ? { doajAverageWeeksToPublication: averageWeeks }
          : {}),
        ...(hasApc !== undefined ? { doajHasApc: hasApc } : {}),
        ...(optionalValue(optionalColumns.apcAmount)
          ? {
              doajApcAmount:
                optionalValue(optionalColumns.apcAmount)?.slice(0, 128),
            }
          : {}),
        ...(doajApcInformationUrl ? { doajApcInformationUrl } : {}),
        ...(hasWaiverPolicy !== undefined
          ? { doajHasWaiverPolicy: hasWaiverPolicy }
          : {}),
        ...(doajWaiverPolicyUrl ? { doajWaiverPolicyUrl } : {}),
        ...(hasOtherFees !== undefined
          ? { doajHasOtherFees: hasOtherFees }
          : {}),
        ...(doajOtherFeesInformationUrl
          ? { doajOtherFeesInformationUrl }
          : {}),
        ...(optionalValue(optionalColumns.preservation)
          ? {
              doajPreservationServices:
                optionalValue(optionalColumns.preservation)?.slice(0, 1024),
            }
          : {}),
        ...(aimsScopeUrl ? { aimsScopeUrl } : {}),
      },
    );
  }
  if (invalidUrls > 0) {
    console.warn("[journal-source-data] skipped invalid DOAJ URLs", {
      count: invalidUrls,
    });
  }
}

async function loadScimago(
  filePath: string,
  filename: string,
  index: JournalSourceIndex,
): Promise<void> {
  const year = yearInFilename(filename);
  if (!year) throw new Error("SCImago filename must include its reporting year");

  const rows = readDelimitedRows(filePath, ";");
  const header = await rows.next();
  if (header.done) throw new Error("SCImago CSV is empty");
  const headers = headerColumnsFromValues(header.value);
  const titleColumn = column(headers, "Title");
  const typeColumn = column(headers, "Type");
  const issnColumn = column(headers, "Issn");
  const scoreColumn = column(headers, "SJR");
  const quartileColumn = column(headers, "SJR Best Quartile");
  const sourceIdColumn = column(headers, "Sourceid");
  if (
    !titleColumn ||
    !typeColumn ||
    !issnColumn ||
    !scoreColumn ||
    !quartileColumn ||
    !sourceIdColumn
  ) {
    throw new Error("SCImago CSV has an unexpected column layout");
  }

  for await (const row of rows) {
    if (rowText(row, typeColumn).toLowerCase() !== "journal") continue;
    const title = rowText(row, titleColumn);
    const sourceId = rowText(row, sourceIdColumn);
    if (!title || !sourceId) continue;

    const score = numberValue(rowText(row, scoreColumn));
    const hIndexColumn = column(headers, "H index");
    const openAccessColumn = column(headers, "Open Access");
    const openAccessDiamondColumn = column(headers, "Open Access Diamond");
    const categoriesColumn = column(headers, "Categories");
    const areasColumn = column(headers, "Areas");
    const hIndex = hIndexColumn
      ? integerValue(rowText(row, hIndexColumn))
      : undefined;
    const openAccess = openAccessColumn
      ? yesNoValue(rowText(row, openAccessColumn))
      : undefined;
    const openAccessDiamond = openAccessDiamondColumn
      ? yesNoValue(rowText(row, openAccessDiamondColumn))
      : undefined;
    const categories = categoriesColumn
      ? splitValues(rowText(row, categoriesColumn))
      : [];
    const areas = areasColumn ? splitValues(rowText(row, areasColumn)) : [];
    const quartileText = rowText(row, quartileColumn).toUpperCase();
    const quartile =
      quartileText === "Q1" ||
      quartileText === "Q2" ||
      quartileText === "Q3" ||
      quartileText === "Q4"
        ? quartileText
        : undefined;
    const identifiers = rowText(row, issnColumn).split(/[;,]/);
    addRecord(index, identifiers, {
      ...(score !== undefined ? { sjrScore: score } : {}),
      ...(quartile ? { sjrQuartile: quartile } : {}),
      sjrYear: year,
      ...(hIndex !== undefined ? { scimagoHIndex: hIndex } : {}),
      ...(openAccess !== undefined
        ? { scimagoOpenAccess: openAccess }
        : {}),
      ...(openAccessDiamond !== undefined
        ? { scimagoOpenAccessDiamond: openAccessDiamond }
        : {}),
      ...(categories.length > 0 ? { scimagoCategories: categories } : {}),
      ...(areas.length > 0 ? { scimagoAreas: areas } : {}),
      ...( /^\d+$/.test(sourceId)
        ? {
            sjrSourceUrl: `https://www.scimagojr.com/journalsearch.php?q=${sourceId}&tip=sid`,
          }
        : {}),
    });
  }
}

let cachedIndex: Promise<JournalSourceIndex> | undefined;

export function getJournalSourceIndex(): Promise<JournalSourceIndex> {
  if (!cachedIndex) {
    const loadIndex = async () => {
      const startedAt = performance.now();
      const dataDirectory = join(process.cwd(), "data");
      const files = await readdir(dataDirectory);
      const abdc = findSingleFile(files, DATA_FILE_PATTERNS.abdc, "ABDC");
      const doaj = findSingleFile(files, DATA_FILE_PATTERNS.doaj, "DOAJ");
      const scopus = findSingleFile(files, DATA_FILE_PATTERNS.scopus, "Scopus");
      const scimago = findSingleFile(files, DATA_FILE_PATTERNS.scimago, "SCImago");
      const jcr = findSingleFile(files, DATA_FILE_PATTERNS.jcr, "JCR");
      const wos = findSingleFile(files, DATA_FILE_PATTERNS.wos, "Web of Science");
      const index: JournalSourceIndex = new Map();

      await loadAbdc(join(dataDirectory, abdc), index);
      await loadDoaj(join(dataDirectory, doaj), doaj, index);
      await loadScimago(join(dataDirectory, scimago), scimago, index);
      await loadScopus(join(dataDirectory, scopus), scopus, index);
      await loadJcr(join(dataDirectory, jcr), jcr, index);
      await loadWos(join(dataDirectory, wos), wos, index);

      console.info("[journal-source-data] loaded ISSN records", {
        durationMs: Math.round(performance.now() - startedAt),
        issnCount: index.size,
        abdc,
        doaj,
        scopus,
        scimago,
        jcr,
        wos,
      });
      return index;
    };
    cachedIndex = loadIndex().catch((error: unknown) => {
      cachedIndex = undefined;
      throw error;
    });
  }
  return cachedIndex;
}

export function findJournalSourceData(
  index: JournalSourceIndex,
  identifiers: Array<string | null | undefined>,
): JournalSourceData {
  const result: JournalSourceData = {};
  for (const identifier of identifiers) {
    const normalized = normalizeIssn(identifier);
    if (!normalized) continue;
    const candidate = index.get(normalized);
    if (!candidate) continue;

    const alreadyVerified = result.scopusStatus === "VERIFIED";
    const verifiedSourceUrl = result.scopusSourceUrl;
    const verifiedVersion = result.scopusDataVersion;
    const previousJcrDisciplines = result.jcrDisciplines ?? [];
    const previousJcrCategoryQuartiles = result.jcrCategoryQuartiles ?? [];
    const previousJcrQuartile = result.jcrQuartile;
    const previousWosCategories = result.wosCategories ?? [];
    const previousWosIndexes = result.wosIndexes ?? [];
    Object.assign(result, candidate);
    if (previousWosCategories.length || candidate.wosCategories?.length) {
      result.wosCategories = [
        ...new Set([
          ...previousWosCategories,
          ...(candidate.wosCategories ?? []),
        ]),
      ];
    }
    if (previousWosIndexes.length || candidate.wosIndexes?.length) {
      result.wosIndexes = [
        ...new Set([...previousWosIndexes, ...(candidate.wosIndexes ?? [])]),
      ];
    }
    if (previousJcrDisciplines.length || candidate.jcrDisciplines?.length) {
      result.jcrDisciplines = [
        ...new Set([
          ...previousJcrDisciplines,
          ...(candidate.jcrDisciplines ?? []),
        ]),
      ];
    }
    if (
      previousJcrCategoryQuartiles.length ||
      candidate.jcrCategoryQuartiles?.length
    ) {
      result.jcrCategoryQuartiles = [
        ...new Set([
          ...previousJcrCategoryQuartiles,
          ...(candidate.jcrCategoryQuartiles ?? []),
        ]),
      ];
    }
    if (previousJcrQuartile && candidate.jcrQuartile) {
      result.jcrQuartile = bestJcrQuartile(
        previousJcrQuartile,
        candidate.jcrQuartile,
      );
    }
    if (candidate.scopusStatus === "VERIFIED" || alreadyVerified) {
      result.scopusStatus = "VERIFIED";
      if (alreadyVerified && candidate.scopusStatus !== "VERIFIED") {
        result.scopusSourceUrl = verifiedSourceUrl;
        result.scopusDataVersion = verifiedVersion;
      }
    }
  }
  return result;
}
