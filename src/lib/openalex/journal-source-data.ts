import { createReadStream } from "node:fs";
import { readdir } from "node:fs/promises";
import { join } from "node:path";

import ExcelJS from "exceljs";

import { normalizeIssn } from "@/lib/journal-identifiers";
import { validateExternalUrl } from "@/lib/external-url";

export type JournalSourceData = {
  doajListed?: true;
  doajSubjects?: string;
  aimsScopeUrl?: string;
  scopusStatus?: "VERIFIED" | "STALE";
  scopusSourceUrl?: string;
  scopusDataVersion?: string;
  abdcRanking?: "A_STAR" | "A" | "B" | "C";
  abdcYear?: number;
  sjrScore?: number;
  sjrQuartile?: "Q1" | "Q2" | "Q3" | "Q4";
  sjrYear?: number;
  sjrSourceUrl?: string;
};

export type JournalSourceIndex = Map<string, JournalSourceData>;

const DATA_FILE_PATTERNS = {
  abdc: /^ABDC-JQL-.*\.xlsx$/i,
  doaj: /^doaj_journalcsv_.*\.csv$/i,
  scopus: /^ext_list_.*\.xlsx$/i,
  scimago: /^scimagojr.*\.csv$/i,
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

function yearInFilename(file: string): number | undefined {
  const match = file.match(/(?:^|[^0-9])(20\d{2})(?:[^0-9]|$)/);
  return match ? Number(match[1]) : undefined;
}

function scopusVersionInFilename(file: string): string | undefined {
  const match = file.match(/ext_list_([A-Za-z]{3})_(20\d{2})/i);
  return match ? `${match[1]} ${match[2]}` : undefined;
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
  if (!titleColumn || !printIssnColumn || !onlineIssnColumn || !rankingColumn) {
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

    for await (const row of worksheet) {
      if (!headers) {
        headers = headerColumns(row);
        continue;
      }

      const sourceTypeColumn = column(headers, "Source Type");
      const titleColumn = column(headers, "Source Title");
      const issnColumn = column(headers, "ISSN");
      const eissnColumn = column(headers, "EISSN");
      const statusColumn = column(headers, "Active or Inactive");
      const recordIdColumn = column(headers, "Sourcerecord ID");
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

      addRecord(
        index,
        [cellText(row, issnColumn), cellText(row, eissnColumn)],
        {
          scopusStatus: status === "Active" ? "VERIFIED" : "STALE",
          scopusSourceUrl: `https://www.scopus.com/sourceid/${encodeURIComponent(recordId)}`,
          scopusDataVersion: version,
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
  if (
    !titleColumn ||
    !printIssnColumn ||
    !onlineIssnColumn ||
    !subjectsColumn ||
    !aimsScopeColumn
  ) {
    throw new Error("DOAJ CSV has an unexpected column layout");
  }

  let invalidAimsScopeUrls = 0;
  for await (const row of rows) {
    if (!rowText(row, titleColumn)) continue;
    const subjects = rowText(row, subjectsColumn)
      .split(/[;|]/)
      .map((subject) => subject.trim())
      .find(Boolean);
    const rawAimsScopeUrl = rowText(row, aimsScopeColumn);
    let aimsScopeUrl: string | null = null;
    if (rawAimsScopeUrl) {
      try {
        aimsScopeUrl = validateExternalUrl(
          rawAimsScopeUrl,
          "DOAJ aims and scope URL",
          2048,
        );
      } catch {
        invalidAimsScopeUrls += 1;
      }
    }
    addRecord(
      index,
      [rowText(row, printIssnColumn), rowText(row, onlineIssnColumn)],
      {
        doajListed: true,
        ...(subjects ? { doajSubjects: subjects.slice(0, 64) } : {}),
        ...(aimsScopeUrl ? { aimsScopeUrl } : {}),
      },
    );
  }
  if (invalidAimsScopeUrls > 0) {
    console.warn("[journal-source-data] skipped invalid DOAJ scope URLs", {
      count: invalidAimsScopeUrls,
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
      const index: JournalSourceIndex = new Map();

      await loadAbdc(join(dataDirectory, abdc), index);
      await loadDoaj(join(dataDirectory, doaj), index);
      await loadScimago(join(dataDirectory, scimago), scimago, index);
      await loadScopus(join(dataDirectory, scopus), scopus, index);

      console.info("[journal-source-data] loaded ISSN records", {
        durationMs: Math.round(performance.now() - startedAt),
        issnCount: index.size,
        abdc,
        doaj,
        scopus,
        scimago,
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
    Object.assign(result, candidate);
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
