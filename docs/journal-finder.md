# Journal Finder — /journals Section: Match Abstracts to Journals

A search bar in the **/journals** section where users paste their paper abstract and receive ranked journal suggestions for where to submit. Reuses ScholarBase's existing embedding pipeline so journals are matched by semantic content, not just keywords.

## Integration with the OpenAlex importer

The Journal Finder works from the existing `Journal` table. The OpenAlex
workflow is a staging-first, resumable Coolify scheduled task; it does not add
a second journal database. Imported descriptions and the existing embedding
worker provide the initial matching pool.

Here's how they work together:

### How They Relate

| Aspect | OpenAlex importer (`docs/openalex-journal-import.md`) | Journal Finder (`docs/journal-finder.md`) |
|---|---|---|
| **What it adds** | Incremental OpenAlex journal catalog imports into `Journal` | Search bar in /journals that matches abstracts to journals |
| **Journal source** | OpenAlex directory (basic quality gates) | Existing + new journals in ScholarBase DB (user-created + imported) |
| **Embeddings** | Imported journals are picked up by the existing embedding worker | Any journal with an embedding appears automatically (including imported ones) |
| **Matching** | N/A (seed is read-only directory) | Cosine similarity against `Journal.embedding` |
| **New journals** | The cursor job adds or refreshes rows periodically | Any journal with an embedding appears automatically |
| **User-created journals** | Not applicable | Included immediately after creation + embedding |
| **User interface** | N/A (scheduled route) | Search bar + results on `/journals` page |

### Implementation Order (Recommended)

1. **Pilot the OpenAlex importer in staging** (documented in
   `docs/openalex-journal-import.md`)
   - Use an existing dedicated ScholarBase catalog user ID or email.
   - Start with `GET /api/cron/import-openalex-journals?limit=5`.
   - Confirm the rows appear as that user, with `about`, provenance, and index
     statuses in the existing `Journal` table.
   - Keep the embedding cron scheduled separately.

2. **Implement the Journal Finder** (documented in `docs/journal-finder.md`)
   - The finder will immediately have journals to match against (the imported ones)
   - New journals added via `/journals/add` also get embedded automatically
   - API endpoint + frontend as described in the finder doc

3. **Optional external metrics** (separate future work)
   - Import Scopus/ABDC/SJR only from approved, licensed or institution-provided datasets
   - Do not infer those rankings from OpenAlex metadata

### Command Sequence

```bash
# Step 1: Staging pilot (writes at most five catalog rows)
curl -H "Authorization: Bearer $CRON_SECRET" \
  "https://staging.example.com/api/cron/import-openalex-journals?limit=5"

# Step 2: Continue the bounded staging import after the pilot is verified
curl -H "Authorization: Bearer $CRON_SECRET" \
  "https://staging.example.com/api/cron/import-openalex-journals?limit=25"

# Step 3: Implement Journal Finder against Journal.about + embeddings
#   - API endpoint: src/app/api/journals/find-by-abstract/route.ts
#   - Frontend: components/journal-finder/JournalFinder.tsx on /journals page
#   - Uses the same embedding model; imported and user-created journals are the pool
```

### Why Do This Order?

- **Step 1–2** incrementally give you a journal pool with embeddings, so the finder can be validated safely before a full catalog sync.
- **Step 3** adds the user-facing feature. Because the embeddings already exist, the finder can be validated against real staging data.

### If You Reverse the Order

If you implement the Journal Finder **before** importing OpenAlex data:

- The finder will work with whatever journals already exist in ScholarBase (user‑created only, no OpenAlex data).
- You’ll get a functional feature faster, but the journal pool will be smaller.
- You can always enable the scheduled importer later and the finder will automatically include the new rows once their embeddings are available.

### File Locations

| File | Purpose |
|---|---|
| `docs/seed-openalex-journals.md` | Short import policy and safe entry point |
| `docs/openalex-journal-import.md` | Full staging, Coolify, metadata, indexation, and pilot runbook |
| `docs/journal-finder.md` | Journal‑finder specification and integration with imported `Journal` rows |
| `src/lib/openalex/import-journals.ts` | Bounded, resumable importer used by the protected cron route |
| `src/app/api/journals/find-by-abstract/route.ts` | API endpoint to create (per finder doc) |
| `components/journal-finder/` | Frontend component directory (create per finder doc) |

### When to Implement Each

| Priority | Trigger | Action |
|---|---|---|
| **P0 — Core data** | New ScholarBase installation or fresh catalog needed | Run the staging importer in `docs/openalex-journal-import.md` |
| **P1 — Core feature** | Users need help finding venues for their papers | Implement `docs/journal-finder.md` |
| **P1 + P0 — Both** | You want both a curated journal directory AND an abstract‑matching tool | Do Step 1–2 of the sequence above, then implement the finder |
| **P2 — Polish** | Add approved external metrics | Design a separate provenance-aware enrichment job |

### Integration Summary

```
                         +----------------------+
                         |  Coolify OpenAlex job |
                         |  (bounded importer)   |
                         +----------+-----------+
                                    |
                                    v  (catalog + user journals + embeddings)
                         +----------------------+
                         |   journals in DB     |
                         |   (user‑created +     |
                         |    imported from OpenAlex) |
                         +----------+-----------+
                                    |
                                    v  (cosine similarity search)
                         +----------------------+
                         |  docs/journal-finder  |
                         |  (abstract‑to‑journal |
                         |   matcher on /journals)|
                         +----------------------+
```

### Key Takeaway

- **Run the staging importer first** → you get a populated existing `Journal` table with descriptions, provenance, index status, and embeddings.
- **Then implement the finder** → it immediately has data to match against.
- **Optionally enrich** with approved cross‑matches (Scopus/ABDC/Web of Science).
- **Both documentation files** are ready for you to read and act on.

### Quick Start Recap

```bash
# 1. Check the runbook → `docs/openalex-journal-import.md`
# 2. Run the staging pilot → `GET /api/cron/import-openalex-journals?limit=5`
# 3. Inspect staging rows and embedding queue
# 4. Implement the finder → `docs/journal-finder.md` → API + frontend
```

The importer runbook and finder specification are cross-referenced. The
recommended sequence is staging pilot → inspect metadata/indexation/activity →
enable larger batches → implement abstract matching.

