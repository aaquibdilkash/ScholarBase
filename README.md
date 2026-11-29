# ScholarBase

A high-performance academic networking platform built with Next.js 16, TypeScript, Prisma, and PostgreSQL. Production runs in Docker on Coolify hosted on Oracle Cloud Infrastructure A1 Flex. Authentication, PostgreSQL, Storage, and Realtime are provided by our self-hosted Supabase instance.

## Architecture

ScholarBase is a research-community platform combining social feed functionality with research infrastructure:

- **Social Feed** - Posts, comments, votes, bookmarks, follows
- **Research Infrastructure** - Journals, supervisors, publications, surveys, admissions, academic positions, call for papers, grants
- **Communication** - Messaging, notifications, push notifications
- **Content** - Blogs, research tools, learning resources

### Tech Stack

- **Frontend**: Next.js 16.3.7 (App Router), React 19.2.4, TypeScript 5
- **Backend**: Server Actions, API Routes
- **Database**: PostgreSQL via Prisma 7.10 and self-hosted Supabase
- **Caching/Rate Limiting**: Upstash Redis
- **Queue/Async**: Upstash QStash
- **Media**: self-hosted Supabase Storage
- **Email**: Resend
- **Push Notifications**: Web Push API
- **Monitoring**: Sentry
- **Validation**: Zod

### Performance Architecture

Key performance optimizations implemented:

1. **Materialized Counters**: `totalVotes`, `totalComments`, `totalBookmarks` stored as static integers
2. **Filtered Selects**: User vote/bookmark state fetched in main query to avoid N+1
3. **Indexed Queries**: Strategic B-Tree indexes on feed ordering, trending, nested comments
4. **Cursor Pagination**: Efficient infinite scroll without offset-based pagination
5. **Optimistic UI**: Instant feedback for votes, follows, bookmarks
6. **Zero-Compute Reads**: Dashboard stats via `pg_class.reltuples` raw SQL

### Database Connection Strategy

- **Production**: One bounded application pool per container, with Coolify-managed services and Supabase connection limits monitored directly
- **Connection pooling**: `pg` pool with 20s idle timeout, 10s connection timeout
- **SSL**: Configured for production (see `src/lib/db.ts`)

### Background Processing

- **Cron Jobs**: Coolify scheduled tasks and QStash jobs with `CRON_SECRET` protection
  - `update-trending`: Recalculate trending scores
  - `trim-maintenance`: Clean up old conversations
  - `cleanup-deadlines`: Remove expired deadlines
  - `trim-soft-deleted-posts`: Purge old soft-deleted content
  - `daily-digest` / `weekly-digest`: Email digests

- **Async Notifications**: QStash for fan-out notification delivery
- **Push Notifications**: Web Push with VAPID keys

### Security Features

- **Authentication**: self-hosted Supabase Auth + Google OAuth
- **Authorization**: Server-side checks for ownership, admin, frozen/deleted accounts
- **Rate Limiting**: Upstash Redis sliding window (with graceful degradation)
- **Input Validation**: Zod schemas on all server actions and API routes
- **Soft Deletes**: Content preserved with `isDeleted` flag + tombstone pattern
- **Cron Protection**: Timing-safe `CRON_SECRET` comparison

## Development

### Prerequisites

- Node.js 22+
- PostgreSQL database and self-hosted Supabase configuration
- Environment variables (see `.env.example`)

### Setup

```bash
# Install dependencies
npm install

# Set up environment variables
cp .env.example .env
# Edit .env with your credentials

# Generate Prisma client
npx prisma generate

# Run database migrations
npx prisma migrate dev

# Start development server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) to view the application.

### Available Scripts

| Script               | Description                  |
| -------------------- | ---------------------------- |
| `npm run dev`        | Start development server     |
| `npm run build`      | Build for production         |
| `npm run start`      | Start production server      |
| `npm run lint`       | Run ESLint                   |
| `npm run typecheck`  | Run TypeScript type checking |
| `npm run test`       | Run tests with Vitest        |
| `npm run test:watch` | Run tests in watch mode      |

### Testing

All tests live in the top-level `test/` directory, grouped into subfolders by the
module they exercise. The folder name mirrors the `src/` module it covers, and
tests import production code through the `@/` alias rather than relative paths.

```
test/
├── auth/      # src/lib/supabase-jwt.ts
├── email/     # src/lib/email-normalizer.ts, src/lib/email-domain-allowlist.ts
├── feed/      # src/lib/feed-stitch.ts, src/lib/feed-cache.ts
└── surveys/   # src/lib/surveys/*
```

Naming convention: `<module-name>.test.ts`. Place a new suite in the subfolder
that matches its module; `vitest.config.ts` picks up everything under `test/`.

### Environment Variables

See `.env.example` for all required variables.

## Deployment

### Coolify on Oracle A1 Flex

CI builds the ARM64 Docker image, pushes it to GHCR, and triggers the matching
Coolify application for staging or production. The Docker migration stage runs
`prisma migrate deploy`. Review the Coolify and Prisma runbooks before changing
the database or deployment environment.

### Local/manual

```bash
npm run build
npm run start
```

## Database Management

### Migrations

```bash
# Create new migration
npx prisma migrate dev --name <migration_name>

# Apply migrations to production
npx prisma migrate deploy

# Check migration status
npx prisma migrate status
```

For detailed migration recovery procedures, see [Prisma.md](./Prisma.md).

## Project Structure

```
src/
├── app/                    # Next.js App Router
│   ├── api/               # API routes
│   ├── admin/            # Admin dashboard
│   └── ...               # Other page routes
├── components/           # React components
├── lib/                  # Server-side libraries
│   ├── auth.ts          # Authentication utilities
│   ├── db.ts            # Prisma client setup
│   ├── transactions.ts  # Vote/comment transaction logic
│   └── ...
├── app/actions/         # Server Actions
└── types/              # TypeScript types
```

## Testing

```bash
npm run typecheck
npm run lint
npm run test
```

## License

MIT License - see [LICENSE](./LICENSE) for details.
