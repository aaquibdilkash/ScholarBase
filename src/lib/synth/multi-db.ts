import {
  matchJournalTiersForBatch,
  resolveJournalTierBadge,
} from "./journal-tiers";
import type { SynthSearchResponse } from "./openalex";
import { normalizeDoi } from "./parsers";
import type { PaperCandidate, SynthSearchFilters } from "./types";

export type SynthLiveSource =
  | "openalex"
  | "crossref"
  | "pubmed"
  | "europepmc"
  | "arxiv"
  | "semanticscholar"
  | "doaj";

const REQUEST_TIMEOUT_MS = 18_000;
const USER_AGENT = "ScholarBase-ScholarSynth/1.0 (+https://scholarbase.app)";

async function attachJournalTiers(
  candidates: PaperCandidate[],
): Promise<PaperCandidate[]> {
  if (candidates.length === 0) return candidates;
  const lookup = await matchJournalTiersForBatch({
    issns: candidates.map((c) => c.journalIssn),
    titles: candidates.map((c) => c.journalName),
  });
  return candidates.map((c) => ({
    ...c,
    journalTier: resolveJournalTierBadge(lookup, {
      issns: [c.journalIssn],
      journalTitle: c.journalName,
    }),
  }));
}

/**
 * Crossref REST API (free, no key required, multidisciplinary — Humanities,
 * Engineering, Business, Law, Medicine, Science).
 */
export async function searchCrossrefPapers(
  query: string,
  filters: SynthSearchFilters = {},
): Promise<SynthSearchResponse> {
  const page = Math.max(1, filters.page ?? 1);
  const perPage = Math.min(100, Math.max(10, filters.perPage ?? 40));
  const offset = (page - 1) * perPage;

  const url = new URL("https://api.crossref.org/works");
  if (query.trim()) url.searchParams.set("query", query.trim());
  url.searchParams.set("rows", String(perPage));
  url.searchParams.set("offset", String(offset));
  const filterParts: string[] = ["type:journal-article"];
  if (filters.yearFrom) filterParts.push(`from-pub-date:${filters.yearFrom}-01-01`);
  if (filters.yearTo) filterParts.push(`until-pub-date:${filters.yearTo}-12-31`);
  url.searchParams.set("filter", filterParts.join(","));

  const res = await fetch(url.toString(), {
    headers: { Accept: "application/json", "User-Agent": USER_AGENT },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!res.ok) {
    throw new Error(`Crossref search failed (${res.status}).`);
  }
  const data = (await res.json()) as {
    message?: {
      "total-results"?: number;
      items?: Array<{
        DOI?: string;
        title?: string[];
        author?: Array<{ given?: string; family?: string }>;
        abstract?: string;
        "container-title"?: string[];
        ISSN?: string[];
        URL?: string;
        "is-referenced-by-count"?: number;
        "references-count"?: number;
        published?: { "date-parts"?: number[][] };
        issued?: { "date-parts"?: number[][] };
      }>;
    };
  };

  const items = data.message?.items ?? [];
  const mapped: PaperCandidate[] = items
    .map((item) => {
      const title = item.title?.[0]?.replace(/\s+/g, " ").trim();
      if (!title) return null;
      const doi = normalizeDoi(item.DOI);
      const year =
        item.published?.["date-parts"]?.[0]?.[0] ??
        item.issued?.["date-parts"]?.[0]?.[0] ??
        null;
      const abstract = item.abstract
        ? item.abstract.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()
        : null;
      return {
        tempId: doi || title.slice(0, 64),
        openAlexId: null,
        doi,
        title,
        authors: (item.author ?? [])
          .map((a) => [a.given, a.family].filter(Boolean).join(" ").trim())
          .filter(Boolean),
        publicationYear: typeof year === "number" ? year : null,
        abstract,
        journalName: item["container-title"]?.[0]?.trim() || null,
        journalIssn: item.ISSN?.[0] ?? null,
        openAlexSourceId: null,
        oaPdfUrl: null,
        landingUrl: item.URL || (doi ? `https://doi.org/${doi}` : null),
        citationCount: item["is-referenced-by-count"] ?? 0,
        referencedCount: item["references-count"] ?? 0,
        referencedWorks: [],
        journalTier: null,
        sourceDb: "OTHER_IMPORT" as const,
      };
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x));

  const enriched = await attachJournalTiers(mapped);
  return {
    results: enriched,
    totalOpenAlexHits: data.message?.["total-results"] ?? enriched.length,
    filteredCount: enriched.length,
    page,
    perPage,
    cached: false,
    usedBroadTierFilter: false,
    compiledOpenAlexUrl: url.toString(),
  };
}

/**
 * Europe PMC REST API (free, no key required — Biomedical, Life Sciences,
 * Psychology, Health, and open-access PMC full text).
 */
export async function searchEuropePmcPapers(
  query: string,
  filters: SynthSearchFilters = {},
): Promise<SynthSearchResponse> {
  const page = Math.max(1, filters.page ?? 1);
  const perPage = Math.min(100, Math.max(10, filters.perPage ?? 40));

  const parts: string[] = [];
  if (query.trim()) parts.push(`(${query.trim()})`);
  if (filters.yearFrom || filters.yearTo) {
    parts.push(
      `PUB_YEAR:[${filters.yearFrom ?? 1900} TO ${filters.yearTo ?? 2030}]`,
    );
  }
  if (filters.openAccessOnly) parts.push("OPEN_ACCESS:y");
  const fullQuery = parts.join(" AND ") || "OPEN_ACCESS:y";

  const url = new URL("https://www.ebi.ac.uk/europepmc/webservices/rest/search");
  url.searchParams.set("query", fullQuery);
  url.searchParams.set("format", "json");
  url.searchParams.set("resultType", "core");
  url.searchParams.set("pageSize", String(perPage));
  url.searchParams.set("page", String(page));

  const res = await fetch(url.toString(), {
    headers: { Accept: "application/json", "User-Agent": USER_AGENT },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!res.ok) {
    throw new Error(`Europe PMC search failed (${res.status}).`);
  }
  const data = (await res.json()) as {
    hitCount?: number;
    resultList?: {
      result?: Array<{
        id?: string;
        pmid?: string;
        pmcid?: string;
        doi?: string;
        title?: string;
        authorString?: string;
        pubYear?: string;
        abstractText?: string;
        journalTitle?: string;
        journalIssn?: string;
        citedByCount?: number;
        isOpenAccess?: string;
      }>;
    };
  };

  const mapped: PaperCandidate[] = (data.resultList?.result ?? [])
    .map((item) => {
      const title = item.title?.replace(/\s+/g, " ").trim();
      if (!title) return null;
      const doi = normalizeDoi(item.doi);
      const pmcid = item.pmcid?.trim();
      return {
        tempId: doi || item.pmid || pmcid || title.slice(0, 64),
        openAlexId: null,
        doi,
        title,
        authors: (item.authorString ?? "")
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        publicationYear: item.pubYear ? Number(item.pubYear) || null : null,
        abstract: item.abstractText
          ? item.abstractText.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()
          : null,
        journalName: item.journalTitle?.trim() || null,
        journalIssn: item.journalIssn?.trim() || null,
        openAlexSourceId: null,
        oaPdfUrl: pmcid
          ? `https://europepmc.org/backend/ptpmcrender.fcgi?accid=${pmcid}&blobtype=pdf`
          : null,
        landingUrl: doi
          ? `https://doi.org/${doi}`
          : item.pmid
            ? `https://pubmed.ncbi.nlm.nih.gov/${item.pmid}/`
            : null,
        citationCount: item.citedByCount ?? 0,
        referencedCount: 0,
        referencedWorks: [],
        journalTier: null,
        sourceDb: "PUBMED_IMPORT" as const,
      };
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x));

  const enriched = await attachJournalTiers(mapped);
  return {
    results: enriched,
    totalOpenAlexHits: data.hitCount ?? enriched.length,
    filteredCount: enriched.length,
    page,
    perPage,
    cached: false,
    usedBroadTierFilter: false,
    compiledOpenAlexUrl: url.toString(),
  };
}

/**
 * PubMed E-utilities (free, no key required — Medicine, Nursing, Public Health,
 * Dentistry, Psychology, Allied Health).
 */
export async function searchPubMedPapers(
  query: string,
  filters: SynthSearchFilters = {},
): Promise<SynthSearchResponse> {
  const page = Math.max(1, filters.page ?? 1);
  const perPage = Math.min(50, Math.max(10, filters.perPage ?? 25));
  const retstart = (page - 1) * perPage;

  const termParts: string[] = [];
  if (query.trim()) termParts.push(`(${query.trim()})`);
  if (filters.yearFrom || filters.yearTo) {
    termParts.push(
      `(${filters.yearFrom ?? 1900}[DP] : ${filters.yearTo ?? 2030}[DP])`,
    );
  }
  const term = termParts.join(" AND ") || "systematic review[Title]";

  const searchUrl = new URL(
    "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi",
  );
  searchUrl.searchParams.set("db", "pubmed");
  searchUrl.searchParams.set("term", term);
  searchUrl.searchParams.set("retmode", "json");
  searchUrl.searchParams.set("retmax", String(perPage));
  searchUrl.searchParams.set("retstart", String(retstart));

  const sRes = await fetch(searchUrl.toString(), {
    headers: { "User-Agent": USER_AGENT },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!sRes.ok) throw new Error(`PubMed search failed (${sRes.status}).`);
  const sData = (await sRes.json()) as {
    esearchresult?: { count?: string; idlist?: string[] };
  };

  const ids = sData.esearchresult?.idlist ?? [];
  const totalHits = Number(sData.esearchresult?.count ?? "0") || ids.length;
  if (ids.length === 0) {
    return {
      results: [],
      totalOpenAlexHits: totalHits,
      filteredCount: 0,
      page,
      perPage,
      cached: false,
      usedBroadTierFilter: false,
      compiledOpenAlexUrl: searchUrl.toString(),
    };
  }

  const sumUrl = new URL(
    "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi",
  );
  sumUrl.searchParams.set("db", "pubmed");
  sumUrl.searchParams.set("id", ids.join(","));
  sumUrl.searchParams.set("retmode", "json");

  const dRes = await fetch(sumUrl.toString(), {
    headers: { "User-Agent": USER_AGENT },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!dRes.ok) throw new Error(`PubMed summary fetch failed (${dRes.status}).`);
  const dData = (await dRes.json()) as {
    result?: Record<
      string,
      {
        uid?: string;
        title?: string;
        authors?: Array<{ name?: string }>;
        pubdate?: string;
        fulljournalname?: string;
        source?: string;
        issn?: string;
        essn?: string;
        articleids?: Array<{ idtype?: string; value?: string }>;
      }
    >;
  };

  const mapped: PaperCandidate[] = ids
    .map((id) => {
      const rec = dData.result?.[id];
      const title = rec?.title?.replace(/<[^>]+>/g, "").trim();
      if (!title) return null;
      const doiRaw = rec?.articleids?.find((a) => a.idtype === "doi")?.value;
      const pmcId = rec?.articleids?.find((a) => a.idtype === "pmc")?.value;
      const doi = normalizeDoi(doiRaw);
      const yearMatch = rec?.pubdate?.match(/\b(19|20)\d{2}\b/);
      return {
        tempId: doi || `pmid-${id}`,
        openAlexId: null,
        doi,
        title,
        authors: (rec?.authors ?? []).map((a) => a.name || "").filter(Boolean),
        publicationYear: yearMatch ? Number(yearMatch[0]) : null,
        abstract: null,
        journalName: rec?.fulljournalname || rec?.source || null,
        journalIssn: rec?.issn || rec?.essn || null,
        openAlexSourceId: null,
        oaPdfUrl: pmcId
          ? `https://pmc.ncbi.nlm.nih.gov/articles/${pmcId}/pdf/`
          : null,
        landingUrl: doi
          ? `https://doi.org/${doi}`
          : `https://pubmed.ncbi.nlm.nih.gov/${id}/`,
        citationCount: 0,
        referencedCount: 0,
        referencedWorks: [],
        journalTier: null,
        sourceDb: "PUBMED_IMPORT" as const,
      };
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x));

  const enriched = await attachJournalTiers(mapped);
  return {
    results: enriched,
    totalOpenAlexHits: totalHits,
    filteredCount: enriched.length,
    page,
    perPage,
    cached: false,
    usedBroadTierFilter: false,
    compiledOpenAlexUrl: searchUrl.toString(),
  };
}

/**
 * arXiv API (free, no key required — CS, AI/ML, Physics, Math, Economics, Stats).
 */
export async function searchArxivPapers(
  query: string,
  filters: SynthSearchFilters = {},
): Promise<SynthSearchResponse> {
  const page = Math.max(1, filters.page ?? 1);
  const perPage = Math.min(50, Math.max(10, filters.perPage ?? 25));
  const start = (page - 1) * perPage;

  const url = new URL("https://export.arxiv.org/api/query");
  url.searchParams.set("search_query", `all:${query.trim() || "machine learning"}`);
  url.searchParams.set("start", String(start));
  url.searchParams.set("max_results", String(perPage));

  const res = await fetch(url.toString(), {
    headers: { "User-Agent": USER_AGENT },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`arXiv search failed (${res.status}).`);
  const xml = await res.text();

  const totalMatch = xml.match(/<opensearch:totalResults[^>]*>(\d+)<\/opensearch:totalResults>/i);
  const entries = Array.from(xml.matchAll(/<entry>([\s\S]*?)<\/entry>/gi));
  const decode = (s: string) =>
    s
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/\s+/g, " ")
      .trim();

  const mapped: PaperCandidate[] = entries
    .map((m) => {
      const e = m[1];
      const title = decode(e.match(/<title>([\s\S]*?)<\/title>/i)?.[1] ?? "");
      if (!title) return null;
      const abs = decode(e.match(/<summary>([\s\S]*?)<\/summary>/i)?.[1] ?? "");
      const pub = e.match(/<published>(\d{4})/i)?.[1];
      const idUrl = e.match(/<id>([\s\S]*?)<\/id>/i)?.[1]?.trim() ?? "";
      const pdfLink = idUrl ? idUrl.replace("/abs/", "/pdf/") : null;
      const authors = Array.from(e.matchAll(/<name>([\s\S]*?)<\/name>/gi)).map((a) =>
        decode(a[1]),
      );
      return {
        tempId: idUrl || title.slice(0, 64),
        openAlexId: null,
        doi: null,
        title,
        authors,
        publicationYear: pub ? Number(pub) : null,
        abstract: abs || null,
        journalName: "arXiv Preprint",
        journalIssn: null,
        openAlexSourceId: null,
        oaPdfUrl: pdfLink,
        landingUrl: idUrl || null,
        citationCount: 0,
        referencedCount: 0,
        referencedWorks: [],
        journalTier: null,
        sourceDb: "OTHER_IMPORT" as const,
      };
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x));

  return {
    results: mapped,
    totalOpenAlexHits: totalMatch ? Number(totalMatch[1]) : mapped.length,
    filteredCount: mapped.length,
    page,
    perPage,
    cached: false,
    usedBroadTierFilter: false,
    compiledOpenAlexUrl: url.toString(),
  };
}

/**
 * Semantic Scholar Graph API (multidisciplinary + AI TL;DR).
 * Free without key (shared 1 req/sec pool); set SEMANTIC_SCHOLAR_API_KEY
 * for higher dedicated throughput.
 */
export async function searchSemanticScholarPapers(
  query: string,
  filters: SynthSearchFilters = {},
): Promise<SynthSearchResponse> {
  const page = Math.max(1, filters.page ?? 1);
  const perPage = Math.min(100, Math.max(10, filters.perPage ?? 20));
  const offset = (page - 1) * perPage;

  const url = new URL("https://api.semanticscholar.org/graph/v1/paper/search");
  url.searchParams.set("query", query.trim() || "systematic review");
  url.searchParams.set("limit", String(perPage));
  url.searchParams.set("offset", String(offset));
  url.searchParams.set(
    "fields",
    "paperId,title,authors,year,abstract,externalIds,venue,journal,citationCount,referenceCount,openAccessPdf,url,tldr",
  );
  if (filters.yearFrom || filters.yearTo) {
    url.searchParams.set(
      "year",
      `${filters.yearFrom ?? 1900}-${filters.yearTo ?? new Date().getFullYear() + 1}`,
    );
  }
  if (filters.openAccessOnly) {
    url.searchParams.set("openAccessPdf", "");
  }

  const headers: Record<string, string> = { "User-Agent": USER_AGENT };
  const apiKey = process.env.SEMANTIC_SCHOLAR_API_KEY?.trim();
  if (apiKey) headers["x-api-key"] = apiKey;

  const res = await fetch(url.toString(), {
    headers,
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  if (res.status === 429) {
    throw new Error(
      "Semantic Scholar rate limit reached (1 req/sec without API key). Retry shortly or add SEMANTIC_SCHOLAR_API_KEY.",
    );
  }
  if (!res.ok) {
    throw new Error(`Semantic Scholar search failed (${res.status}).`);
  }

  const json = (await res.json()) as {
    total?: number;
    data?: Array<{
      paperId?: string;
      title?: string;
      authors?: Array<{ name?: string }>;
      year?: number;
      abstract?: string | null;
      externalIds?: { DOI?: string; ArXiv?: string };
      venue?: string;
      journal?: { name?: string };
      citationCount?: number;
      referenceCount?: number;
      openAccessPdf?: { url?: string } | null;
      url?: string;
      tldr?: { text?: string } | null;
    }>;
  };

  const rawItems = json.data ?? [];
  const mapped: PaperCandidate[] = rawItems
    .filter((item) => Boolean(item.title?.trim()))
    .map((item, idx) => {
      const doi = normalizeDoi(item.externalIds?.DOI);
      const journalName = item.journal?.name || item.venue || null;
      return {
        tempId: `s2-${item.paperId ?? idx}-${page}`,
        openAlexId: null,
        doi,
        title: item.title!.trim(),
        authors: (item.authors ?? [])
          .map((a) => a.name?.trim())
          .filter((n): n is string => Boolean(n)),
        publicationYear: item.year ?? null,
        abstract: item.abstract?.trim() || item.tldr?.text?.trim() || null,
        journalName,
        journalIssn: null,
        openAlexSourceId: null,
        oaPdfUrl: item.openAccessPdf?.url ?? null,
        landingUrl: item.url ?? (doi ? `https://doi.org/${doi}` : null),
        citationCount: item.citationCount ?? 0,
        referencedCount: item.referenceCount ?? 0,
        referencedWorks: [],
        journalTier: null,
        sourceDb: "OTHER_IMPORT" as const,
      };
    });

  const enriched = await attachJournalTiers(mapped);
  return {
    results: enriched,
    totalOpenAlexHits: json.total ?? enriched.length,
    filteredCount: enriched.length,
    page,
    perPage,
    cached: false,
    usedBroadTierFilter: false,
    compiledOpenAlexUrl: url.toString(),
  };
}

/**
 * DOAJ (Directory of Open Access Journals) public search API.
 * 100% free, no API key required, peer-reviewed Open Access across all fields.
 */
export async function searchDoajPapers(
  query: string,
  filters: SynthSearchFilters = {},
): Promise<SynthSearchResponse> {
  const page = Math.max(1, filters.page ?? 1);
  const perPage = Math.min(100, Math.max(10, filters.perPage ?? 20));
  const cleaned = query.trim() || "systematic review";

  const url = new URL(
    `https://doaj.org/api/search/articles/${encodeURIComponent(cleaned)}`,
  );
  url.searchParams.set("page", String(page));
  url.searchParams.set("pageSize", String(perPage));

  const res = await fetch(url.toString(), {
    headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  if (!res.ok) {
    throw new Error(`DOAJ search failed (${res.status}).`);
  }

  const json = (await res.json()) as {
    total?: number;
    results?: Array<{
      id?: string;
      bibjson?: {
        title?: string;
        abstract?: string;
        year?: string;
        author?: Array<{ name?: string }>;
        identifier?: Array<{ type?: string; id?: string }>;
        journal?: { title?: string; issns?: string[] };
        link?: Array<{ type?: string; url?: string; content_type?: string }>;
      };
    }>;
  };

  const mapped: PaperCandidate[] = (json.results ?? [])
    .map((entry, idx) => {
      const b = entry.bibjson;
      const title = b?.title?.trim();
      if (!title) return null;

      const doiRaw = b?.identifier?.find((i) => i.type?.toLowerCase() === "doi")?.id;
      const doi = normalizeDoi(doiRaw);
      const issn = b?.journal?.issns?.[0] ?? null;
      const fulltext = b?.link?.find((l) => l.type?.toLowerCase() === "fulltext")?.url ?? null;
      const yearNum = b?.year ? Number.parseInt(b.year, 10) : NaN;

      return {
        tempId: `doaj-${entry.id ?? idx}-${page}`,
        openAlexId: null,
        doi,
        title,
        authors: (b?.author ?? [])
          .map((a) => a.name?.trim())
          .filter((n): n is string => Boolean(n)),
        publicationYear: Number.isFinite(yearNum) ? yearNum : null,
        abstract: b?.abstract?.trim() || null,
        journalName: b?.journal?.title?.trim() || null,
        journalIssn: issn,
        openAlexSourceId: null,
        oaPdfUrl: fulltext && fulltext.toLowerCase().includes(".pdf") ? fulltext : null,
        landingUrl: fulltext ?? (doi ? `https://doi.org/${doi}` : null),
        citationCount: 0,
        referencedCount: 0,
        referencedWorks: [],
        journalTier: null,
        sourceDb: "OTHER_IMPORT" as const,
      };
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x));

  const enriched = await attachJournalTiers(mapped);
  return {
    results: enriched,
    totalOpenAlexHits: json.total ?? enriched.length,
    filteredCount: enriched.length,
    page,
    perPage,
    cached: false,
    usedBroadTierFilter: false,
    compiledOpenAlexUrl: url.toString(),
  };
}
