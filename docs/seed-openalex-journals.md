# OpenAlex journal import

OpenAlex journal seeding is now a bounded, resumable Coolify scheduled task.
The importer lives in `src/lib/openalex/import-journals.ts` and is exposed by:

```text
GET /api/cron/import-openalex-journals?limit=25
Authorization: Bearer $CRON_SECRET
```

Do not run a standalone database seed script. The route uses the staging
application's Prisma connection, Upstash lock/cursor state, and the existing
embedding worker. See [openalex-journal-import.md](./openalex-journal-import.md)
for environment variables, scheduling, and the pilot checklist.

## Import policy

The first pass accepts sources that:

- are typed as journals;
- have a valid ISSN-L;
- have at least 50 works; and
- have published within the configured recent-year window.

Rows are idempotent by OpenAlex source ID and are also checked against existing
ISSNs. They are marked `dataSource=OPENALEX` and attributed to the configured
ScholarBase catalog user, with a real publish activity row for each new record.
Batch imports do not fan out follower notifications.

Each accepted row also receives an `about` description: the importer first
reads the journal homepage and falls back to a bounded description from
OpenAlex topics and publisher. The description is stored in `Journal.about`
alongside its source URL and fetch time, allowing the future Journal Finder to
match an abstract against the journal's scope as well as its embedding.

OpenAlex metrics and listing flags are metadata, not evidence of Scopus, Web of
Science, or ABDC accreditation. Those external rankings require separate,
licensed or institution-provided sources and must not be inferred from OpenAlex.
The importer can call approved ISSN lookup adapters when configured, but only
an explicit `{ "indexed": true|false }` or `{ "found": true|false }` response
changes an external index status.
