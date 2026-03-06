# Finder — Comprehensive Project Guide

> LinkedIn Job Search & Auto-Apply tool built with Next.js, Playwright, BullMQ, and AI-powered form filling via LiteRouter.

---

## Architecture Overview

```
┌──────────────────────────────────────────────┐
│           Frontend  (Next.js Client)         │
│   page.tsx  +  UserProfileForm.tsx           │
│   ├─ Job search form with filters            │
│   ├─ Saved search profiles (localStorage)    │
│   └─ User profile editor (localStorage)      │
└────────────────┬─────────────────────────────┘
                 │  POST /api/jobs/search   (synchronous)
                 │  POST /api/jobs/apply    (queues a job)
                 ▼
┌──────────────────────────────────────────────┐
│        API Routes  (Next.js Server)          │
│   app/api/jobs/search/route.ts               │
│   app/api/jobs/apply/route.ts                │
└────────┬─────────────────┬───────────────────┘
         │                 │
         ▼                 ▼
   Playwright          BullMQ Queue
   (search only)       (Redis-backed)
                           │
                           ▼
              ┌─────────────────────────┐
              │  Worker Process         │
              │  workers/apply-worker   │
              │   1. search LinkedIn    │
              │   2. open each job      │
              │   3. fill form (AI)     │
              │   4. submit             │
              └─────────────────────────┘
```

**Two execution paths:**
- **Search** (`/api/jobs/search`) — runs Playwright synchronously in the API route, returns `JobListing[]` to the browser.
- **Auto-Apply** (`/api/jobs/apply`) — enqueues a BullMQ job. The separate `npm run worker` process picks it up, searches, and applies to each job.

---

## File & Folder Map

### Root config files

| File | Purpose |
|---|---|
| `package.json` | Dependencies, scripts (`dev`, `build`, `worker`, `linkedin:login`) |
| `next.config.js` | Next.js config (defaults) |
| `tsconfig.json` | TypeScript config; path alias `@/*` → project root |
| `tailwind.config.ts` | Tailwind content paths + custom font variables |
| `postcss.config.js` | PostCSS plugins (tailwind + autoprefixer) |
| `.env.local` | Environment variables (not committed) |
| `.linkedin-session.json` | Saved LinkedIn cookies (not committed) |

### `app/` — Next.js App Router

| File | Purpose |
|---|---|
| `layout.tsx` | Root layout: Google Fonts (Outfit + JetBrains Mono), metadata |
| `page.tsx` | **Main UI** — search form, filter selectors, 5 built-in profiles, custom profiles (localStorage), search results list, apply button |
| `globals.css` | Dark theme CSS variables, component classes (`.btn`, `.input`, `.label`) |

### `app/api/jobs/` — API Routes

| File | Endpoint | Method | What it does |
|---|---|---|---|
| `search/route.ts` | `/api/jobs/search` | POST | Validates with Zod → calls `searchLinkedInJobs()` → returns `{ jobs }` |
| `apply/route.ts` | `/api/jobs/apply` | POST | Validates with Zod → adds to BullMQ queue → returns `{ jobId }` |

### `app/components/`

| File | Purpose |
|---|---|
| `UserProfileForm.tsx` | Expandable profile editor with 11 sections. Persists to `localStorage` under key `"finder-user-profile"`. Exports `loadUserProfile()` for other components. |

### `automation/` — Core automation logic

| File | Purpose |
|---|---|
| `types.ts` | All shared TypeScript interfaces: `UserProfile`, `JobListing`, `ApplyResult`, `JobSearchPayload`, `LinkedInSearchFilters`, filter constants |
| `linkedin/index.ts` | Re-exports `searchLinkedInJobs` and `applyToLinkedInJobs` |
| `linkedin/search.ts` | Builds LinkedIn search URL from filters, scrapes job cards via Playwright |
| `linkedin/apply.ts` | **The big file (~1250 lines)** — Easy Apply automation, AI form filling, EEO matching, validation detection, unpaid detection |

### `lib/` — Shared utilities

| File | Purpose |
|---|---|
| `gemini.ts` | LiteRouter AI integration (despite the filename). Calls `https://api.literouter.com/v1/chat/completions`. Model fallback chain: `deepseek-free` → `mistral-free` → `llama-free`. Exports `getFieldAnswer()`, `pickBestOption()`, `FormFieldContext` |
| `queue.ts` | BullMQ queue setup. Queue name `"job-apply"`. Exports `applyQueue` and `createApplyWorker()` |

### `workers/` — Background processes

| File | Purpose |
|---|---|
| `load-env.ts` | Loads `.env.local` via dotenv (worker runs outside Next.js, so env isn't auto-loaded) |
| `apply-worker.ts` | Creates BullMQ worker, logs completion/failure. Run via `npm run worker` |

### `scripts/`

| File | Purpose |
|---|---|
| `linkedin-login.ts` | One-time interactive login. Opens browser → user logs in manually → saves cookies to `.linkedin-session.json`. Run via `npm run linkedin:login` |

---

## Core Data Flow

### 1. User fills profile → localStorage

```
UserProfileForm.tsx
  → user edits fields
  → handleSave()
  → localStorage["finder-user-profile"] = JSON.stringify(profile)
```

The `UserProfile` interface (defined in `automation/types.ts`) contains:
- Basic: fullName, email, phone, currentLocation
- Work: yearsOfExperience, noticePeriod, noticePeriodDays, workPreference, willingToRelocate
- Compensation: currentSalary, expectedSalary, salaryCurrency, currentCTC, expectedCTC
- Locations: comfortableLocations (multi-select Indian cities + custom)
- Skills: skillsExperience (Record<string, number>)
- Experience: experience[] (company, role, from, to)
- Education: degree, field, university, gpa, graduationYear
- Languages: languages[] (name, proficiency)
- Visa: visaStatus, workAuthorization
- Links: linkedinUrl, githubUrl, portfolioUrl, websiteUrl
- Text: coverNote
- Custom: customAnswers (Record<string, string>)

### 2. Search flow

```
page.tsx handleSearch()
  → POST /api/jobs/search { jobTitle, location, filters }
  → route.ts validates with Zod
  → searchLinkedInJobs(options)
      → builds URL: linkedin.com/jobs/search?keywords=...&f_TPR=...&f_E=...
      → launches Playwright Chromium
      → loads .linkedin-session.json cookies
      → navigates to URL
      → scrapes job cards (4 selector strategies)
      → extracts: id, title, company, location, easyApply badge
  → returns JobListing[]
  → page.tsx renders job cards
```

### 3. Apply flow

```
page.tsx handleApply()
  → POST /api/jobs/apply { jobTitle, location, filters, userProfile }
  → route.ts validates with Zod
  → applyQueue.add("apply", jobData)   ← enqueues to Redis
  → returns { jobId }

                    ↓ (worker process picks up)

apply-worker.ts
  → createApplyWorker() callback fires
  → searchLinkedInJobs(filters)         ← searches first
  → applyToLinkedInJobs(jobs, userProfile)
      → for each job:
          1. navigate to job URL
          2. check: already applied? unpaid?
          3. click Easy Apply button (5 strategies)
          4. wait for form (modal or SDUI full-page)
          5. loop up to 15 form steps:
             a. fillFormFields() — AI + heuristics
             b. check for unpaid indicators in form
             c. try Submit button
             d. if validation errors → re-fill + retry once
             e. else click Next/Review/Continue
          6. click Done on confirmation
          7. log result
      → returns ApplyResult[]
```

### 4. Form filling decision tree

```
fillFormFields(page, phone, userProfile)
  │
  ├─ useAI = !!userProfile && !!process.env.LITEROUTER_API_KEY
  │
  ├─ PHONE INPUT
  │   └─ fill with userProfile.phone or env LINKEDIN_PHONE
  │
  ├─ TEXT / NUMBER / EMAIL INPUTS (empty only)
  │   ├─ if useAI → getFieldAnswer(profile, fieldCtx)
  │   │   └─ AI reads label/placeholder/type + full profile summary → returns answer
  │   │
  │   └─ Heuristic fallbacks (regex on label+placeholder+id):
  │       ├─ /city|location/           → currentLocation or comfortableLocations
  │       ├─ /current.?ctc/            → currentCTC
  │       ├─ /expected.?ctc/           → expectedCTC
  │       ├─ /\bctc\b/                 → expectedCTC or currentCTC
  │       ├─ /notice.?period|days/     → noticePeriodDays
  │       ├─ /year|experience/         → yearsOfExperience
  │       ├─ /salary|compensation/     → expectedSalary
  │       ├─ /gpa|score/               → education.gpa
  │       ├─ /linkedin/                → linkedinUrl
  │       ├─ /github/                  → githubUrl
  │       ├─ /portfolio|website/       → portfolioUrl or websiteUrl
  │       ├─ /sponsor/                 → "No"
  │       ├─ /race|ethnic/             → "Asian"
  │       ├─ /disabilit/               → "No"
  │       ├─ /veteran/                 → "No"
  │       ├─ /current.?company/        → experience[0].company
  │       └─ /current.?role|job.?title/→ experience[0].role
  │
  ├─ SELECT DROPDOWNS (placeholder selected only)
  │   ├─ if useAI → pickBestOption(profile, label, options) → select by index
  │   ├─ matchEEODropdown() heuristic:
  │   │   ├─ /race|ethnic/   → option containing "asian"
  │   │   ├─ /disabilit/     → option containing "no" or "don't have"
  │   │   ├─ /veteran/       → option containing "not" or "no"
  │   │   ├─ /sponsor/       → option matching exactly "no"
  │   │   └─ /gender/        → option containing "prefer not"
  │   ├─ Location matching   → compare options to comfortableLocations
  │   └─ Fallback            → first non-placeholder option
  │
  ├─ SDUI RE-SCAN (second pass on all selects still on placeholder)
  │   └─ Same AI + EEO logic as above
  │
  ├─ RADIO BUTTONS (unchecked fieldsets)
  │   ├─ if useAI → pickBestOption(profile, question, radioLabels)
  │   ├─ matchEEORadio() heuristic (same patterns as dropdown)
  │   └─ Fallback → first radio option
  │
  ├─ TEXTAREAS (empty only)
  │   ├─ if useAI → getFieldAnswer(profile, fieldCtx)
  │   └─ Fallback → coverNote or default message
  │
  └─ CHECKBOXES (unchecked)
      └─ Auto-check all (e.g., "I agree to terms")
```

### 5. AI integration (lib/gemini.ts)

```
getFieldAnswer(profile, field)
  → buildProfileSummary(profile)        ← converts profile to readable text
  → prompt = "You are an AI assistant helping fill a job application form..."
           + profile summary
           + field label, placeholder, type, options
  → generateWithFallback(prompt)
      → try deepseek-free
      → on 429 → try mistral-free
      → on 429 → try llama-free
      → on all fail → throw (caller falls back to heuristics)
  → returns answer string

pickBestOption(profile, question, options)
  → same flow but asks for 0-based index
  → parses integer from response
  → validates index is in range
  → fallback: text match in options, then 0
```

---

## Environment Variables

| Variable | Required | Default | Used In |
|---|---|---|---|
| `LITEROUTER_API_KEY` | Yes (for AI) | — | `lib/gemini.ts` |
| `REDIS_HOST` | Yes (for worker) | `localhost` | `lib/queue.ts` |
| `REDIS_PORT` | Yes (for worker) | `6379` | `lib/queue.ts` |
| `REDIS_USERNAME` | No | — | `lib/queue.ts` |
| `REDIS_PASSWORD` | No | — | `lib/queue.ts` |
| `HEADLESS` | No | `true` | `search.ts`, `apply.ts` |
| `LINKEDIN_PHONE` | No | — | `apply.ts` (phone fields) |
| `MANUAL_ASSIST` | No | `false` | `apply.ts` |

---

## First-Time Setup

```bash
# 1. Install dependencies
npm install

# 2. Copy env and fill in your keys
# Edit .env.local with LITEROUTER_API_KEY, REDIS_* settings

# 3. Save LinkedIn session (one-time, opens browser for manual login)
npm run linkedin:login

# 4. Start Next.js dev server
npm run dev

# 5. In a SEPARATE terminal, start the background worker
npm run worker

# 6. Open http://localhost:3000
#    → Fill user profile (expand "Application Profile")
#    → Set search filters
#    → Click "Search" or "Auto-Apply"
```

---

## Key Design Decisions

1. **Two-process architecture**: The Next.js server handles the UI and queuing. A separate worker process (`npm run worker`) handles browser automation. This prevents long-running Playwright sessions from blocking the web server.

2. **AI with heuristic fallback**: Every form field is first attempted via LiteRouter AI. If the AI API is unavailable, rate-limited, or returns empty, hardcoded regex-based heuristics fill the field. This ensures forms are always completed.

3. **Multi-strategy selectors**: LinkedIn's DOM changes frequently. Every important interaction (Easy Apply button, form container, job cards) has 3-5 fallback CSS/role selectors to stay resilient.

4. **EEO hardcoded answers**: Race, disability, veteran, sponsorship, and gender questions use hardcoded defaults (Asian, No, No, No, Prefer not to say) both in AI context and heuristic fallback to ensure these common questions never block an application.

5. **Session persistence**: LinkedIn auth is saved once via `linkedin-login.ts` to `.linkedin-session.json` and reused by all Playwright instances (search and apply).

6. **Unpaid detection**: Before clicking Easy Apply AND during form filling, the system checks for "unpaid" keywords in the job description and form text, skipping those jobs automatically.

7. **Validation error recovery**: After each form step submission, the system counts visible validation error messages. If errors exist, it re-fills fields and retries once. If errors persist, it skips the job rather than getting stuck in an infinite loop.
