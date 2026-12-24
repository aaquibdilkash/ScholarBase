import { normalizeIssn } from "@/lib/journal-identifiers";
import type { DeduplicationResult, ParsedBibRecord } from "./types";

export function normalizeDoi(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const cleaned = raw
    .trim()
    .replace(/^https?:\/\/(dx\.)?doi\.org\//i, "")
    .replace(/^doi:\s*/i, "")
    .replace(/[.,;)\]]+$/, "")
    .toLowerCase()
    .trim();
  if (!cleaned || !cleaned.includes("/")) return null;
  return cleaned;
}

export function normalizeTitleKey(raw: string): string {
  return raw
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function parseYear(raw: string | null | undefined): number | null {
  if (!raw) return null;
  const match = raw.match(/\b(19\d{2}|20\d{2})\b/);
  if (!match) return null;
  const year = Number(match[1]);
  return Number.isFinite(year) ? year : null;
}

function splitAuthorList(raw: string): string[] {
  return raw
    .split(/\s+and\s+|;\s*/i)
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Parse RIS exports from Scopus, Web of Science, PubMed, Google Scholar, or Zotero.
 */
export function parseRis(content: string): ParsedBibRecord[] {
  const lines = content.replace(/\r\n/g, "\n").split("\n");
  const records: ParsedBibRecord[] = [];

  let current: Partial<ParsedBibRecord> & { authors: string[]; keywords: string[] } | null = null;
  let lastTag = "";

  const flush = () => {
    if (current && current.title?.trim()) {
      records.push({
        title: current.title.trim(),
        authors: current.authors,
        publicationYear: current.publicationYear ?? null,
        abstract: current.abstract?.trim() || null,
        doi: current.doi ?? null,
        journalName: current.journalName?.trim() || null,
        journalIssn: current.journalIssn ?? null,
        landingUrl: current.landingUrl?.trim() || null,
        keywords: current.keywords,
        sourceFormat: "ris",
      });
    }
    current = null;
    lastTag = "";
  };

  for (const line of lines) {
    const tagMatch = line.match(/^([A-Z0-9]{2})\s{1,2}-\s?(.*)$/);
    if (tagMatch) {
      const [, tag, rawVal] = tagMatch;
      const val = rawVal.trim();
      lastTag = tag;

      if (tag === "TY") {
        flush();
        current = { authors: [], keywords: [] };
        continue;
      }
      if (tag === "ER") {
        flush();
        continue;
      }
      if (!current) {
        current = { authors: [], keywords: [] };
      }

      switch (tag) {
        case "TI":
        case "T1":
        case "CT":
          if (!current.title) current.title = val;
          break;
        case "AU":
        case "A1":
        case "A2":
          if (val) current.authors.push(val);
          break;
        case "PY":
        case "Y1":
        case "DA":
          if (!current.publicationYear) current.publicationYear = parseYear(val);
          break;
        case "AB":
        case "N2":
          current.abstract = current.abstract ? `${current.abstract} ${val}` : val;
          break;
        case "DO":
          current.doi = normalizeDoi(val);
          break;
        case "JO":
        case "JF":
        case "T2":
        case "JA":
          if (!current.journalName) current.journalName = val;
          break;
        case "SN":
          if (!current.journalIssn) {
            const firstIssn = val.split(/[;,\s]+/)[0];
            current.journalIssn = normalizeIssn(firstIssn);
          }
          break;
        case "UR":
        case "L1":
          if (!current.landingUrl && /^https?:\/\//i.test(val)) {
            current.landingUrl = val;
          }
          break;
        case "KW":
          if (val) current.keywords.push(val);
          break;
      }
    } else if (current && lastTag && line.trim()) {
      // Multi-line continuation (e.g., long abstracts)
      if (lastTag === "AB" || lastTag === "N2") {
        current.abstract = `${current.abstract ?? ""} ${line.trim()}`.trim();
      } else if (lastTag === "TI" || lastTag === "T1") {
        current.title = `${current.title ?? ""} ${line.trim()}`.trim();
      }
    }
  }

  flush();
  return records;
}

/**
 * Parse BibTeX (.bib) exports cleanly without external dependencies.
 */
export function parseBibtex(content: string): ParsedBibRecord[] {
  const records: ParsedBibRecord[] = [];
  const entries = content.split(/(?=@[a-zA-Z]+\s*\{)/g);

  for (const entry of entries) {
    const trimmed = entry.trim();
    if (!trimmed.startsWith("@") || /^@(comment|preamble|string)\b/i.test(trimmed)) {
      continue;
    }

    const bodyStart = trimmed.indexOf(",");
    if (bodyStart === -1) continue;
    const body = trimmed.slice(bodyStart + 1);

    const fields: Record<string, string> = {};
    let idx = 0;
    while (idx < body.length) {
      // Skip whitespace & commas
      while (idx < body.length && /[\s,]/.test(body[idx])) idx++;
      if (idx >= body.length || body[idx] === "}") break;

      const keyStart = idx;
      while (idx < body.length && /[a-zA-Z0-9_-]/.test(body[idx])) idx++;
      const key = body.slice(keyStart, idx).toLowerCase();
      while (idx < body.length && /\s/.test(body[idx])) idx++;
      if (body[idx] !== "=") {
        while (idx < body.length && body[idx] !== ",") idx++;
        continue;
      }
      idx++; // skip '='
      while (idx < body.length && /\s/.test(body[idx])) idx++;

      let val = "";
      if (body[idx] === "{") {
        let depth = 1;
        idx++;
        const start = idx;
        while (idx < body.length && depth > 0) {
          if (body[idx] === "{") depth++;
          else if (body[idx] === "}") depth--;
          idx++;
        }
        val = body.slice(start, Math.max(start, idx - 1));
      } else if (body[idx] === '"') {
        idx++;
        const start = idx;
        while (idx < body.length && (body[idx] !== '"' || body[idx - 1] === "\\")) {
          idx++;
        }
        val = body.slice(start, idx);
        if (body[idx] === '"') idx++;
      } else {
        const start = idx;
        while (idx < body.length && body[idx] !== "," && body[idx] !== "}") idx++;
        val = body.slice(start, idx);
      }

      if (key) {
        fields[key] = val.replace(/[{}]/g, "").replace(/\s+/g, " ").trim();
      }
    }

    if (!fields.title) continue;
    const rawIssn = fields.issn?.split(/[;,\s]+/)[0];
    records.push({
      title: fields.title,
      authors: fields.author ? splitAuthorList(fields.author) : [],
      publicationYear: parseYear(fields.year),
      abstract: fields.abstract || null,
      doi: normalizeDoi(fields.doi),
      journalName: fields.journal || fields.booktitle || fields["journal-title"] || null,
      journalIssn: normalizeIssn(rawIssn),
      landingUrl: fields.url && /^https?:\/\//i.test(fields.url) ? fields.url : null,
      keywords: fields.keywords
        ? fields.keywords.split(/[,;]/).map((k) => k.trim()).filter(Boolean)
        : [],
      sourceFormat: "bib",
    });
  }

  return records;
}

function parseCsvRows(content: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;
  const text = content.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n") {
      row.push(cell);
      if (row.some((c) => c.trim())) rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }
  row.push(cell);
  if (row.some((c) => c.trim())) rows.push(row);
  return rows;
}

/**
 * Parse CSV exports (Scopus, OpenAlex, Dimensions, Harzing's Publish or Perish).
 */
export function parseBibliographicCsv(content: string): ParsedBibRecord[] {
  const rows = parseCsvRows(content);
  if (rows.length < 2) return [];
  const headers = rows[0].map((h) => h.trim().toLowerCase());

  const findCol = (candidates: string[]) =>
    headers.findIndex((h) => candidates.some((c) => h === c || h.includes(c)));

  const titleCol = findCol(["title", "document title"]);
  if (titleCol === -1) return [];

  const authorsCol = findCol(["authors", "author(s)", "author"]);
  const yearCol = findCol(["year", "publication year", "pub year"]);
  const abstractCol = findCol(["abstract", "description"]);
  const doiCol = findCol(["doi"]);
  const journalCol = findCol(["source title", "journal", "publication name", "source"]);
  const issnCol = findCol(["issn"]);
  const urlCol = findCol(["link", "url", "articleurl"]);
  const keywordsCol = findCol(["author keywords", "keywords", "index keywords"]);

  const records: ParsedBibRecord[] = [];
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    const title = r[titleCol]?.trim();
    if (!title) continue;

    const rawIssn = issnCol >= 0 ? r[issnCol]?.split(/[;,\s]+/)[0] : undefined;
    const rawUrl = urlCol >= 0 ? r[urlCol]?.trim() : undefined;
    records.push({
      title,
      authors: authorsCol >= 0 && r[authorsCol] ? splitAuthorList(r[authorsCol]) : [],
      publicationYear: yearCol >= 0 ? parseYear(r[yearCol]) : null,
      abstract: abstractCol >= 0 ? r[abstractCol]?.trim() || null : null,
      doi: doiCol >= 0 ? normalizeDoi(r[doiCol]) : null,
      journalName: journalCol >= 0 ? r[journalCol]?.trim() || null : null,
      journalIssn: normalizeIssn(rawIssn),
      landingUrl: rawUrl && /^https?:\/\//i.test(rawUrl) ? rawUrl : null,
      keywords:
        keywordsCol >= 0 && r[keywordsCol]
          ? r[keywordsCol].split(/[,;]/).map((k) => k.trim()).filter(Boolean)
          : [],
      sourceFormat: "csv",
    });
  }

  return records;
}

/**
 * Parse PubMed MEDLINE (.nbib) tagged exports.
 */
export function parsePubMedNbib(content: string): ParsedBibRecord[] {
  const blocks = content.replace(/\r\n/g, "\n").split(/\n\s*\n+/);
  const records: ParsedBibRecord[] = [];

  for (const block of blocks) {
    const lines = block.split("\n");
    let currentTag = "";
    const fields: Record<string, string[]> = {};
    for (const line of lines) {
      const m = line.match(/^([A-Z]{2,4})\s*-\s?(.*)$/);
      if (m) {
        currentTag = m[1];
        const val = m[2].trim();
        if (val) (fields[currentTag] ??= []).push(val);
      } else if (currentTag && /^\s{2,}/.test(line) && fields[currentTag]?.length) {
        const lastIdx = fields[currentTag].length - 1;
        fields[currentTag][lastIdx] = `${fields[currentTag][lastIdx]} ${line.trim()}`.trim();
      }
    }
    const title = fields.TI?.[0]?.trim();
    if (!title) continue;
    const aidDoi = (fields.LID ?? [])
      .concat(fields.AID ?? [])
      .find((v) => /\[doi\]/i.test(v))
      ?.replace(/\s*\[doi\]\s*/i, "");
    const rawIssn = fields.IS?.[0]?.split(/[\s(]+/)[0];
    const pmid = fields.PMID?.[0]?.trim();
    records.push({
      title,
      authors: fields.FAU ?? fields.AU ?? [],
      publicationYear: parseYear(fields.DP?.[0] ?? fields.DEP?.[0]),
      abstract: fields.AB?.join(" ") || null,
      doi: normalizeDoi(aidDoi),
      journalName: fields.JT?.[0] || fields.TA?.[0] || null,
      journalIssn: normalizeIssn(rawIssn),
      landingUrl: aidDoi
        ? `https://doi.org/${normalizeDoi(aidDoi)}`
        : pmid
          ? `https://pubmed.ncbi.nlm.nih.gov/${pmid}/`
          : null,
      keywords: fields.OT ?? fields.MH ?? [],
      sourceFormat: "nbib",
    });
  }
  return records;
}

/**
 * Parse Web of Science plain-text (.ciw) exports.
 */
export function parseWosCiw(content: string): ParsedBibRecord[] {
  const blocks = content.replace(/\r\n/g, "\n").split(/^ER\s*$/m);
  const records: ParsedBibRecord[] = [];
  for (const block of blocks) {
    const lines = block.split("\n");
    let tag = "";
    const fields: Record<string, string[]> = {};
    for (const line of lines) {
      const m = line.match(/^([A-Z0-9]{2})\s+(.*)$/);
      if (m) {
        tag = m[1];
        const val = m[2].trim();
        if (val) (fields[tag] ??= []).push(val);
      } else if (tag && /^\s{3,}/.test(line) && fields[tag]?.length) {
        const idx = fields[tag].length - 1;
        fields[tag][idx] = `${fields[tag][idx]} ${line.trim()}`.trim();
      }
    }
    const title = fields.TI?.[0]?.trim();
    if (!title) continue;
    const doi = normalizeDoi(fields.DI?.[0]);
    records.push({
      title,
      authors: fields.AF ?? fields.AU ?? [],
      publicationYear: parseYear(fields.PY?.[0] ?? fields.PD?.[0]),
      abstract: fields.AB?.join(" ") || null,
      doi,
      journalName: fields.SO?.[0] || fields.JI?.[0] || null,
      journalIssn: normalizeIssn(fields.SN?.[0] ?? fields.EI?.[0]),
      landingUrl: doi ? `https://doi.org/${doi}` : null,
      keywords: (fields.DE ?? fields.ID ?? [])
        .flatMap((k) => k.split(";"))
        .map((s) => s.trim())
        .filter(Boolean),
      sourceFormat: "ciw",
    });
  }
  return records;
}

/**
 * Parse EndNote tagged (.enw) exports.
 */
export function parseEndnoteEnw(content: string): ParsedBibRecord[] {
  const blocks = content.replace(/\r\n/g, "\n").split(/\n\s*\n+/);
  const records: ParsedBibRecord[] = [];
  for (const block of blocks) {
    const fields: Record<string, string[]> = {};
    for (const line of block.split("\n")) {
      const m = line.match(/^%([A-Za-z0-9])\s+(.*)$/);
      if (m) (fields[m[1]] ??= []).push(m[2].trim());
    }
    const title = fields.T?.[0]?.trim();
    if (!title) continue;
    const doi = normalizeDoi(fields.R?.[0]);
    records.push({
      title,
      authors: fields.A ?? [],
      publicationYear: parseYear(fields.D?.[0]),
      abstract: fields.X?.join(" ") || null,
      doi,
      journalName: fields.J?.[0] || fields.B?.[0] || null,
      journalIssn: normalizeIssn(fields["@"]?.[0]),
      landingUrl: fields.U?.[0] && /^https?:\/\//i.test(fields.U[0]) ? fields.U[0] : doi ? `https://doi.org/${doi}` : null,
      keywords: (fields.K ?? []).flatMap((k) => k.split(/[;,]/)).map((s) => s.trim()).filter(Boolean),
      sourceFormat: "enw",
    });
  }
  return records;
}

/**
 * Parse EndNote XML (.xml) record exports without an external XML parser dependency.
 */
export function parseEndnoteXml(content: string): ParsedBibRecord[] {
  const decode = (s: string) =>
    s
      .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
      .replace(/<[^>]+>/g, " ")
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/\s+/g, " ")
      .trim();

  const records: ParsedBibRecord[] = [];
  const recMatches = content.matchAll(/<record\b[^>]*>([\s\S]*?)<\/record>/gi);
  for (const match of recMatches) {
    const body = match[1];
    const titleMatch = body.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
    const title = titleMatch ? decode(titleMatch[1]) : "";
    if (!title) continue;

    const authors = Array.from(body.matchAll(/<author\b[^>]*>([\s\S]*?)<\/author>/gi))
      .map((m) => decode(m[1]))
      .filter(Boolean);
    const yearMatch = body.match(/<year\b[^>]*>([\s\S]*?)<\/year>/i);
    const absMatch = body.match(/<abstract\b[^>]*>([\s\S]*?)<\/abstract>/i);
    const doiMatch = body.match(/<electronic-resource-num\b[^>]*>([\s\S]*?)<\/electronic-resource-num>/i);
    const journalMatch = body.match(/<full-title\b[^>]*>([\s\S]*?)<\/full-title>/i)
      ?? body.match(/<secondary-title\b[^>]*>([\s\S]*?)<\/secondary-title>/i);
    const issnMatch = body.match(/<isbn\b[^>]*>([\s\S]*?)<\/isbn>/i);
    const urlMatch = body.match(/<url\b[^>]*>([\s\S]*?)<\/url>/i);
    const keywords = Array.from(body.matchAll(/<keyword\b[^>]*>([\s\S]*?)<\/keyword>/gi))
      .map((m) => decode(m[1]))
      .filter(Boolean);

    const doi = doiMatch ? normalizeDoi(decode(doiMatch[1])) : null;
    const rawUrl = urlMatch ? decode(urlMatch[1]) : "";
    records.push({
      title,
      authors,
      publicationYear: yearMatch ? parseYear(decode(yearMatch[1])) : null,
      abstract: absMatch ? decode(absMatch[1]) || null : null,
      doi,
      journalName: journalMatch ? decode(journalMatch[1]) || null : null,
      journalIssn: issnMatch ? normalizeIssn(decode(issnMatch[1]).split(/[;,\s]+/)[0]) : null,
      landingUrl: rawUrl && /^https?:\/\//i.test(rawUrl) ? rawUrl : doi ? `https://doi.org/${doi}` : null,
      keywords,
      sourceFormat: "xml",
    });
  }
  return records;
}

export function parseBibliographicFile(
  filename: string,
  content: string,
): ParsedBibRecord[] {
  const ext = filename.split(".").pop()?.toLowerCase();
  if (ext === "nbib" || /^PMID-\s*\d+/m.test(content)) {
    return parsePubMedNbib(content);
  }
  if (ext === "ciw" || /^FN\s+Clarivate|^PT\s+[JCB]/m.test(content)) {
    return parseWosCiw(content);
  }
  if (ext === "enw" || /^%0\s+/m.test(content)) {
    return parseEndnoteEnw(content);
  }
  if (ext === "xml" || /<records\b|<record\b/i.test(content)) {
    const xml = parseEndnoteXml(content);
    if (xml.length > 0) return xml;
  }
  if (ext === "ris" || /^TY\s{1,2}-/m.test(content)) {
    return parseRis(content);
  }
  if (ext === "bib" || /@[a-zA-Z]+\s*\{/.test(content)) {
    return parseBibtex(content);
  }
  if (ext === "csv") {
    return parseBibliographicCsv(content);
  }
  // Fallback auto-detection
  const ris = parseRis(content);
  if (ris.length > 0) return ris;
  const bib = parseBibtex(content);
  if (bib.length > 0) return bib;
  const nbib = parsePubMedNbib(content);
  if (nbib.length > 0) return nbib;
  return parseBibliographicCsv(content);
}

export interface FuzzyDuplicatePair {
  aId: string;
  bId: string;
  aTitle: string;
  bTitle: string;
  aYear: number | null;
  bYear: number | null;
  similarity: number;
  reason: "DOI" | "TITLE";
}

function tokenJaccardSimilarity(a: string, b: string): number {
  const tokensA = new Set(a.split(" ").filter((t) => t.length > 1));
  const tokensB = new Set(b.split(" ").filter((t) => t.length > 1));
  if (tokensA.size === 0 || tokensB.size === 0) return 0;
  let intersect = 0;
  for (const tok of tokensA) {
    if (tokensB.has(tok)) intersect++;
  }
  return intersect / (tokensA.size + tokensB.size - intersect);
}

/**
 * Rayyan-style fuzzy duplicate finder for preprints vs published versions and
 * minor title/punctuation differences (O(n²) guarded to bounded batches).
 */
export function findFuzzyDuplicates(
  items: Array<{ id: string; title: string; doi?: string | null; publicationYear?: number | null }>,
  threshold = 0.82,
): FuzzyDuplicatePair[] {
  const bounded = items.slice(0, 400);
  const prepped = bounded.map((item) => ({
    ...item,
    normDoi: normalizeDoi(item.doi),
    normTitle: normalizeTitleKey(item.title),
  }));
  const pairs: FuzzyDuplicatePair[] = [];

  for (let i = 0; i < prepped.length; i++) {
    for (let j = i + 1; j < prepped.length; j++) {
      const a = prepped[i];
      const b = prepped[j];
      if (a.normDoi && b.normDoi && a.normDoi === b.normDoi) {
        pairs.push({
          aId: a.id,
          bId: b.id,
          aTitle: a.title,
          bTitle: b.title,
          aYear: a.publicationYear ?? null,
          bYear: b.publicationYear ?? null,
          similarity: 1,
          reason: "DOI",
        });
        continue;
      }
      if (!a.normTitle || !b.normTitle) continue;
      if (
        a.publicationYear &&
        b.publicationYear &&
        Math.abs(a.publicationYear - b.publicationYear) > 1
      ) {
        continue;
      }
      const sim =
        a.normTitle === b.normTitle
          ? 1
          : tokenJaccardSimilarity(a.normTitle, b.normTitle);
      if (sim >= threshold) {
        pairs.push({
          aId: a.id,
          bId: b.id,
          aTitle: a.title,
          bTitle: b.title,
          aYear: a.publicationYear ?? null,
          bYear: b.publicationYear ?? null,
          similarity: Number(sim.toFixed(2)),
          reason: "TITLE",
        });
      }
    }
  }
  return pairs.toSorted((x, y) => y.similarity - x.similarity);
}

/**
 * Deterministic PRISMA deduplicator:
 * 1. Exact normalized DOI match
 * 2. Normalized title + publicationYear (or normalized title alone when year matches/missing)
 */
export function deduplicateRecords<
  T extends { title: string; doi?: string | null; publicationYear?: number | null },
>(records: T[], existingKeys?: { dois: Set<string>; titleKeys: Set<string> }): DeduplicationResult<T> {
  const seenDois = new Set<string>(existingKeys?.dois ?? []);
  const seenTitles = new Set<string>(existingKeys?.titleKeys ?? []);
  const unique: T[] = [];
  const duplicateTitles: string[] = [];
  let duplicatesSkipped = 0;

  for (const record of records) {
    const doi = normalizeDoi(record.doi);
    const titleKey = normalizeTitleKey(record.title);
    const titleYearKey = record.publicationYear
      ? `${titleKey}::${record.publicationYear}`
      : titleKey;

    const isDup =
      (doi !== null && seenDois.has(doi)) ||
      (titleKey.length > 0 &&
        (seenTitles.has(titleKey) || seenTitles.has(titleYearKey)));

    if (isDup) {
      duplicatesSkipped++;
      duplicateTitles.push(record.title);
      continue;
    }

    if (doi) seenDois.add(doi);
    if (titleKey) {
      seenTitles.add(titleKey);
      seenTitles.add(titleYearKey);
    }
    unique.push(record);
  }

  return { unique, duplicatesSkipped, duplicateTitles };
}

export function serializeToBibtex(
  items: Array<{
    title: string;
    authors: string[];
    publicationYear: number | null;
    journalName: string | null;
    doi: string | null;
    abstract: string | null;
    landingUrl: string | null;
    tags?: string[];
  }>,
): string {
  return items
    .map((item, index) => {
      const firstAuthor = (item.authors[0] || "scholar").split(/[\s,]+/)[0]?.replace(/[^a-zA-Z0-9]/g, "") || "ref";
      const citeKey = `${firstAuthor.toLowerCase()}${item.publicationYear ?? "nd"}_${index + 1}`;
      const lines = [
        `@article{${citeKey},`,
        `  title = {${item.title.replace(/[{}]/g, "")}},`,
      ];
      if (item.authors.length > 0) {
        lines.push(`  author = {${item.authors.join(" and ").replace(/[{}]/g, "")}},`);
      }
      if (item.journalName) {
        lines.push(`  journal = {${item.journalName.replace(/[{}]/g, "")}},`);
      }
      if (item.publicationYear) {
        lines.push(`  year = {${item.publicationYear}},`);
      }
      if (item.doi) {
        lines.push(`  doi = {${item.doi}},`);
      }
      if (item.landingUrl) {
        lines.push(`  url = {${item.landingUrl}},`);
      }
      if (item.abstract) {
        lines.push(`  abstract = {${item.abstract.replace(/[{}]/g, "")}},`);
      }
      if (item.tags && item.tags.length > 0) {
        lines.push(`  keywords = {${item.tags.join(", ")}},`);
      }
      lines.push("}");
      return lines.join("\n");
    })
    .join("\n\n");
}

export function serializeToRis(
  items: Array<{
    title: string;
    authors: string[];
    publicationYear: number | null;
    journalName: string | null;
    journalIssn: string | null;
    doi: string | null;
    abstract: string | null;
    landingUrl: string | null;
    tags?: string[];
  }>,
): string {
  return items
    .map((item) => {
      const lines = ["TY  - JOUR", `TI  - ${item.title}`];
      for (const author of item.authors) {
        lines.push(`AU  - ${author}`);
      }
      if (item.publicationYear) lines.push(`PY  - ${item.publicationYear}`);
      if (item.journalName) lines.push(`JO  - ${item.journalName}`);
      if (item.journalIssn) lines.push(`SN  - ${item.journalIssn}`);
      if (item.doi) lines.push(`DO  - ${item.doi}`);
      if (item.landingUrl) lines.push(`UR  - ${item.landingUrl}`);
      if (item.abstract) lines.push(`AB  - ${item.abstract.replace(/\r?\n/g, " ")}`);
      for (const tag of item.tags ?? []) {
        lines.push(`KW  - ${tag}`);
      }
      lines.push("ER  -");
      return lines.join("\n");
    })
    .join("\n\n");
}
