# Finder - Job Search & Auto Apply

Search jobs on LinkedIn with filters (including **past 24 hours**) and auto-apply using Playwright.

## Stack

- **Frontend**: Next.js 14, React, Tailwind CSS
- **Backend**: Next.js API Routes (Node.js/TypeScript)
- **Automation**: Playwright (LinkedIn)
- **Queue**: BullMQ + Redis

## LinkedIn Filters

| Filter      | Options                                                                 |
|------------|-------------------------------------------------------------------------|
| Date Posted | Past 24 hours, Past week, Past month, Any time                         |
| Experience  | Internship, Entry level, Associate, Mid-Senior, Director, Executive    |
| Job Type    | Full-time, Part-time, Contract, Temporary, Volunteer, Internship       |
| Remote      | On-site, Remote, Hybrid                                                |

## Setup

```bash
# Install dependencies
npm install

# Install Playwright browsers (required for automation)
npx playwright install chromium

# Optional: Redis for job queue (or use default localhost:6379)
# Copy .env.example to .env and set REDIS_HOST, REDIS_PORT if needed
```

## Run

```bash
# Terminal 1: Next.js dev server
npm run dev

# Terminal 2: Worker (processes auto-apply queue - requires Redis)
npm run worker
```

Open [http://localhost:3000](http://localhost:3000).

## Usage

1. Enter **job title** and optional **location**
2. Select **Date posted** (e.g. Past 24 hours for freshest jobs)
3. Optionally add Experience, Job type, Remote filters
4. **Search jobs** – fetches listings from LinkedIn
5. **Auto-apply (queue)** – queues a job for the worker to search and apply to Easy Apply jobs

> **Note**: Auto-apply requires you to be logged into LinkedIn. Future: use persistent browser state or cookie injection.

## Project Structure

```
automation/
  linkedin/     # Search + apply scripts
  types.ts      # Shared filter types
app/
  api/jobs/     # Search + apply API routes
  page.tsx      # Job search UI
lib/
  queue.ts      # BullMQ queue + worker factory
workers/
  apply-worker.ts
```

## Future

- Indeed, Glassdoor, company career pages
- Persistent LinkedIn session (cookies / storage state)
- Application history dashboard
