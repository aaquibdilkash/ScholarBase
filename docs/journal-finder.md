# Journal Finder

The public `/journal-finder` page lets a scholar paste a paper abstract and receive
up to ten journals ranked by semantic similarity to the journal's available
scope and subject information. The page also retains the searchable journal
catalogue and its trending view.

## Catalogue filters

The catalogue and the abstract matcher share one filter definition,
`JOURNAL_FILTER_SPEC` in `src/lib/list-filters/journal.ts`: Scopus indexing,
Web of Science indexing, JCR quartile, SJR (SCImago) quartile, ABDC tier, and
open-access tier. Every option is backed by a file in the repository's `data/`
folder; Scopus and WoS quartiles are omitted because their source files do not
carry them. Values are whitelisted server-side; the client only sends option
values, never column names.

- The catalogue applies them through the Tri-Split `buildWhere`, so a filtered
  request takes the uncached path and shares the 30/min search budget.
- The abstract matcher appends the same predicates to the pgvector query. A
  filtered search uses a materialized CTE and an exact distance sort instead of
  the HNSW index, which post-filters `WHERE` and can starve the `LIMIT`. Filters
  are applied on submit only.
- Partial indexes on live rows back the filter columns; see
  `prisma/migrations/20261210140000_journal_filter_and_subject_search_indexes`.

## Filter roadmap

The spec type is the extension point. Candidates, each already backed by a
`Journal` column unless noted:

- **APC** (has / none) and **DOAJ listed**: boolean field kind.
- **JCR impact factor**, **SJR score**, **h-index**, **weeks to publication**:
  range field kind.
- **Subject area** (JCR disciplines, SCImago areas, Scopus ASJC): needs an
  array-containment operator and a searchable multi-select, since the option
  list is large.
- **Publisher** and **language**: text / many-option select.
- **Sort** by impact factor, votes, or rating: needs loader `buildOrderBy`
  support plus a stable cursor tiebreaker (already designed for elsewhere).
- **Country / region**: present in the `/data` sources but not yet in the
  schema, so it needs an import first.


Journal profiles, add/edit pages, and the abstract-matching endpoint use the
`/journal-finder` namespace. The previous `/journals` page and API paths
permanently redirect so existing links continue to work.

## What goes into a journal embedding

The journal projection in `src/lib/semantic/text.ts` includes:

- journal title and primary subject area
- curated/About scope text
- DOAJ subjects and keywords
- Scopus subject areas
- JCR disciplines
- SCImago categories and subject areas
- publisher

It intentionally excludes Impact Factor, SJR score, quartiles, citation
counts, indexing status, APC, and other selection metrics. Those values do not
describe topical fit; available structured values are shown on each result as
context instead. The database trigger watches every projected column so a
metadata update queues a fresh vector.

The worker splits a journal's complete fit profile into bounded chunks,
repeats the journal title in each chunk, and averages their normalized vectors
into one stored journal embedding. The Journal Finder API applies the same
chunk-and-average approach to submitted abstracts before the cosine search.
This keeps subject data after long scope text from being silently dropped at
MiniLM's 256-token limit. The abstract draft is stored in the user's browser
local storage until cleared; it is sent to the server only when they submit a
search and is not written to the database or application logs.

Only active, embedded journals with at least one scope or subject signal can
rank. Up to ten results are returned in cosine-similarity order. The interface
does not present a similarity number as a probability or acceptance estimate.
It asks scholars to confirm current scope, fees, and submission requirements
with the publisher. Missing metadata is not inferred.

## API contract

`POST /api/journal-finder/find-by-abstract`

```json
{ "abstract": "The paper abstract, between 100 and 6,000 characters." }
```

The route is public, accepts JSON, and allows 20 requests per hour per hashed
visitor IP. It fails closed if Upstash rate limiting is unavailable, because
abstract matching uses CPU and database resources. Invalid, oversized, limited,
and unavailable requests return explicit non-success HTTP statuses. Responses
are marked `Cache-Control: no-store`.

The route runs on Node.js because the embedding pipeline uses ONNX Runtime. The
model is loaded lazily and shares the process cache with the embedding worker.
The first request on a cold process can take longer while the model is loaded.

## Deploy and backfill

The migration
`prisma/migrations/20261205202000_journal_finder_embeddings/migration.sql`
updates the Journal embedding trigger, clears old journal vectors, and queues
all active journal rows for re-embedding. This is required: the old vectors
were built without DOAJ, Scopus, JCR, and SCImago subject metadata. The
outbox/worker keeps the operation resumable, but results will be sparse until
the queue drains.

1. Deploy all pending schema and Journal Finder migrations to staging.
2. Keep the protected `/api/cron/embed-content` task enabled. Start with a
   small `limit` and monitor duration and failures; increase gradually.
3. Confirm the embedding queue drains and that journals with scope/category
   information have vectors.
4. Test with abstracts from several disciplines and inspect whether the top
   results plausibly fit. This is a semantic discovery aid, not a peer-reviewed
   recommendation or a guarantee of journal acceptance.
5. After staging review, deploy the same migrations and monitor the production
   queue. Do not apply migrations manually to a live database; use the normal
   deployment pipeline.

The existing OpenAlex importer populates the journal catalogue and source
metadata; see [the importer runbook](./openalex-journal-import.md). The optional
About-summary job may improve scope coverage, but the finder does not depend on
AI-generated summaries being present. Web of Science and CiteScore are not
required for topical matching and remain future enrichment work.
