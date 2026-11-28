# OpenAlex journal importer

The staging importer is a bounded, resumable Coolify cron route:

```text
GET /api/cron/import-openalex-journals?limit=25
Authorization: Bearer $CRON_SECRET
```

Each run reads one OpenAlex cursor page, imports at most 100 accepted sources,
and stores the next cursor in Upstash Redis. Re-running a page is safe because
the OpenAlex source ID is unique. A Redis lock prevents overlapping Coolify
tasks. After reaching the end, the importer waits 24 hours before starting a
fresh cursor scan for newly added or changed sources.

Imported rows are marked `dataSource=OPENALEX` and are posted by the configured
ScholarBase catalog user. They are deliberately normal visible journal posts:
`isFrozen=false`, `isAnonymous=false`, the catalog user's `journalCount` is
incremented for each new row, and each new row gets a real `PUBLISHED` activity
entry. A batch does not fan out follower notifications. The existing embedding
worker processes their semantic vectors separately.

## Staging environment

Set these in the staging application and Coolify task:

```env
OPENALEX_IMPORT_AUTHOR_ID=<id of the staging ScholarBase catalog User row>
OPENALEX_IMPORT_AUTHOR_EMAIL=<alternative; resolved against the staging User table>
OPENALEX_API_KEY=<optional OpenAlex key>
OPENALEX_MIN_LAST_PUBLICATION_YEAR=2024
SCOPUS_ISSN_LOOKUP_URL_TEMPLATE=<approved endpoint containing {issn}>
ABDC_ISSN_LOOKUP_URL_TEMPLATE=<approved endpoint containing {issn}>
WOS_ISSN_LOOKUP_URL_TEMPLATE=<approved endpoint containing {issn}>
CRON_SECRET=<same secret used by the app>
```

Use either the user ID or email, not a password. The ID is the database primary
key of the existing staging user account; it is not a new database. The
importer uses the app's existing `DATABASE_URL`, Upstash, and TLS configuration.
Never point this task at production while piloting it.

The staging user should be a dedicated catalog identity such as
`journals@scholarbase.app`. It must already exist in the staging `User` table.
The importer does not sign in, store a password, or create that account. If the
email form is used, the server resolves the email to its user ID before writing.

## Coolify task

Start with every five minutes:

```bash
curl --fail --silent --show-error \
  -H "Authorization: Bearer $CRON_SECRET" \
  "https://staging.example.com/api/cron/import-openalex-journals?limit=25"
```

Keep `/api/cron/embed-content?limit=10` scheduled separately. The importer
does not load the embedding model or block on vector generation.

## Pilot checklist

1. Deploy the migration to staging.
2. Confirm the catalog user exists and configure either its ID or email.
3. Run the route once with `limit=5` and inspect the JSON result.
4. Verify the rows have OpenAlex provenance, the catalog user as `authorId`,
   `isFrozen=false`, `isAnonymous=false`, and visible journal activity.
5. Confirm the embedding queue receives the rows and the embedding cron drains
   it, so abstract matching can use the imported `about` text and vector.
6. Increase to `limit=25` only after the pilot is clean.

## What is written to `Journal`

The importer keeps the complete catalog record in the existing `Journal` table;
it does not add a second journal database. It writes the normalized title,
ISSN-L, publisher, homepage, subject area, and an `about` description. The
description is fetched from the journal homepage when possible, using the
page's meta description, aims-and-scope text, or title. If that fetch is not
usable, a bounded fallback is built from OpenAlex topics and publisher. The
source URL and fetch time are stored in `aboutSourceUrl` and `aboutFetchedAt`.

OpenAlex provenance and metrics include the source ID, update date, publication
years, works count, cited-by count, h-index, two-year mean citedness, core and
DOAJ flags, topics, and listing labels. These fields are available for the
journal list and for future ranking/filtering.

The existing index fields are also populated in the same row:

| Field | Meaning |
|---|---|
| `scopusIndexStatus` | Result of the configured Scopus ISSN lookup |
| `abdcIndexStatus` | Result of the configured ABDC ISSN lookup |
| `wosIndexStatus` | Result of the configured Web of Science ISSN lookup |
| `*CheckedAt` | Time that the lookup was attempted |
| `*SourceUrl` | Endpoint used for the lookup |

Without a configured approved endpoint the status is `UNAVAILABLE`. A response
is marked `VERIFIED` or `NOT_FOUND` only when it explicitly returns
`{"indexed":true|false}` or `{"found":true|false}`. A successful HTTP response
without that explicit boolean remains `UNKNOWN`; OpenAlex's `is_core`, DOAJ,
or `listed_in` values are never treated as Scopus, ABDC, or Web of Science
proof.

## Batch and safety behavior

- The route is protected by `Authorization: Bearer $CRON_SECRET`.
- `limit` is bounded to 1–100; the normal Coolify value is 25.
- Upstash stores the OpenAlex cursor, completion timestamp, and a five-minute
  lock, preventing overlapping scheduled runs.
- OpenAlex source IDs are unique and the ISSN check avoids duplicate journals.
- New rows are imported; existing OpenAlex rows are refreshed on later scans.
- Homepage and index lookups have timeouts and SSRF-safe URL validation.
- After a full scan, the importer waits 24 hours before rescanning for changes.
- Journal embeddings remain a separate background job and are not generated in
  the import request.

OpenAlex metadata is source metadata, not a quality or indexing guarantee.
`openAlexListedIn`, `openAlexIsCore`, and `openAlexDoajListed` must not be
treated as Scopus, Web of Science, or ABDC accreditation. Each external
endpoint must return an explicit JSON `{ "indexed": true|false }` or
`{ "found": true|false }`; otherwise the corresponding status remains
`UNKNOWN` or `UNAVAILABLE`.
