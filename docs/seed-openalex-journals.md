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

The importer accepts sources that:

- are typed as journals;
- have a valid ISSN-L;
- have a display name.

It does not exclude older or lower-volume journals. Publication year and works
count are retained as ranking signals for the future Journal Finder.

Rows are idempotent by OpenAlex source ID and are also checked against existing
ISSNs. They are marked `dataSource=OPENALEX` and attributed to the configured
ScholarBase catalog user. Each new row increments that user's journal count,
but imports do not create user activity or follower notifications.

The importer stores the homepage URL from OpenAlex but does not request that
homepage or any third-party index service. New rows leave `about` empty so the
catalog account can fill in verified scope information later.

On subsequent scans, only OpenAlex-owned fields are refreshed. The importer
preserves the catalog account, visibility, `about` text, manual journal
metrics, and index assessments.

OpenAlex metrics and listing flags are metadata, not evidence of Scopus, Web of
Science, or ABDC accreditation. Those external rankings require separate,
licensed or institution-provided sources and must not be inferred from OpenAlex.
