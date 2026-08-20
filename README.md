# Shrameco Studio

An AI-powered brand content studio and social media auto-publisher. Users define a
brand profile (voice, content pillars, colors, typography, logo), then generate,
render, publish, and schedule social content across **LinkedIn, Instagram,
X (Twitter), Facebook, and YouTube**.

> UI title: "Brand Content Studio" / "BrandStudio". Package name: `shrameco_auto_studio`.

---

## Features

- **Multi-platform publishing & scheduling** — LinkedIn (posts, carousels, PDFs,
  videos, articles), Instagram (posts, reels, stories), Facebook (posts, links,
  carousels, stories, reels, videos), X (posts via X API v2 or Buffer), YouTube
  (shorts, videos, posts with Auto-Pilot trends).
- **AI copywriter** — OpenRouter (default `google/gemini-2.5-flash`) generates
  platform-aware captions.
- **AI media generation** — Pollinations images and fal.ai (Minimax) short videos.
- **Brand-aware template engine** — shared `CardChassis` design system with 6
  active templates (Announcement, Quote Card, Metric Stat, Tip List, Event
  Countdown, Hiring Poster) plus client-side PNG export via `html-to-image`.
- **Live insights** — per-platform analytics with real API data and demo mocks.
- **Resilient demo mode** — the whole flow works end-to-end without MongoDB or
  real platform credentials.

---

## Tech Stack

- **Next.js 14** (App Router) + **React 18** + **TypeScript** (strict)
- **Tailwind CSS** + **framer-motion** + **lucide-react**
- **MongoDB Atlas** via **Mongoose 8** (with an in-process `memoryStore` fallback)
- **JWT** auth (httpOnly `auth_token` cookie, bcrypt hashing)
- **recharts** (insights charts), **react-dropzone**, **react-hook-form**,
  **pdf-lib** (LinkedIn carousel PDFs), **@vercel/blob** (serverless media storage)

---

## Getting Started

```bash
# 1. Install dependencies
npm install

# 2. Configure environment variables
cp .env.example .env.local
# ...edit .env.local with your real values

# 3. Run in development
npm run dev

# 4. Production build & start
npm run build
npm run start
```

> See `.env.example` for the full list of variables and which are required.

---

## Environment Variables

See **`.env.example`** for the complete, commented reference. At a minimum:

| Variable | Required | Purpose |
|----------|----------|---------|
| `MONGODB_URI` | ✅ | MongoDB connection string |
| `JWT_SECRET` | ✅ | Signs auth tokens (long random string) |
| `CRON_SECRET` | optional | Only if you enable Vercel Cron (Pro) for unattended scheduling |
| `BLOB_READ_WRITE_TOKEN` | ✅ (prod) | Vercel Blob storage for uploaded/generated media |
| `OPENROUTER_API_KEY` | optional | AI caption generation (demo fallback exists) |
| `FAL_AI_API_KEY` | optional | AI short-video generation |
| `*_CLIENT_ID/SECRET/REDIRECT_URI` | optional | Per-platform OAuth (per platform) |
| `BUFFER_API_KEY` | optional | Routes X publishing through Buffer |

---

## Project Structure

```
app/
  (auth)/            login, signup
  (onboarding)/      brand profile wizard
  (dashboard)/       dashboard shell (auth + brand gating)
    dashboard/
      page.tsx       home (metrics, queue, recent posts)
      create/        content studio (templates + AI + publish/schedule)
      publish/       scheduling calendar / queue
      youtube|instagram|facebook|linkedin|x/   per-platform studios
      insights/      cross-platform analytics
  api/               all API routes (auth, brand, content, generate, jobs,
                     social/*, upload, og-metadata)
  feed-preview/      simulated published-post preview
components/
  app-sidebar.tsx    main navigation + connected channels
  templates/         brand template components (CardChassis engine)
  ui/                Button, Input, GlassCard, BrandLogo, chart, Sidebar, Navbar
context/
  BrandContext.tsx   brand visual state shared with templates
lib/
  ai/llm.ts          OpenRouter caption generation
  auth/jwt.ts        JWT sign/verify + session helper
  db/                mongoose, memoryStore, apiCache
  files/             userUploads, mediaStore (Blob + local fallback)
  jobs/              in-process job registry + processors
  services/scheduler.ts  background publishing scheduler
  social/            per-platform services, publisher, oauth, carousel, pdf
  templates/         (removed) template catalog
models/              User, BrandProfile, SocialAccount, ContentItem,
                     ScheduledVideo, YoutubeUpload
```

---

## API Routes

- **Auth:** `/api/auth/{login,signup,logout,me,profile,forgot-password}`
- **Brand:** `/api/brand`
- **Content:** `/api/content`
- **Generation:** `/api/generate` (copy), `/api/generate-image`, `/api/generate-video`
- **Jobs:** `/api/jobs`, `/api/jobs/[id]`
- **Social:** `/api/social/{accounts,connect,disconnect,callback,assist,publish,schedule,schedule/tick}`,
  per-platform `/api/social/{platform}/insights`, YouTube
  `/{history,status,trends}`, `/api/social/carousel/generate`
- **Media:** `/api/upload`, `/api/og-metadata`

---

## Deployment (Vercel)

1. Push the repository to GitHub and import it in Vercel (or use the Vercel CLI).
2. Add all environment variables from `.env.example` in the **Vercel dashboard**
   (Settings → Environment Variables). `.env.local` is gitignored and never deployed.
3. Create a **Vercel Blob store** and paste its read/write token into
   `BLOB_READ_WRITE_TOKEN`.
4. **Scheduled publishing on the free (Hobby) plan** needs **no cron.** The
   dashboard's `LiveNotificationPoller` polls `/api/social/schedule` every ~45s
   (and on tab focus), and that route auto-publishes any due posts. So scheduled
   posts go out near-real-time while you (or anyone) have the dashboard open.
   Trade-off: nothing publishes if nobody has the site open.
   - *(Optional, Pro plan:)* enable **Vercel Cron** to hit
     `/api/social/schedule/tick` (e.g. hourly) for unattended 24/7 publishing.
     Set `CRON_SECRET`; Vercel authenticates with
     `Authorization: Bearer <CRON_SECRET>`. `vercel.json` is currently empty —
     add a `crons` entry when you upgrade.
5. Set each platform's **redirect URI** to your deployed domain (must match what
   you registered in each developer console).
6. Deploy. After deploying, smoke-test: login, dashboard, create a text and an
   image post, upload media, AI image/video generation, a scheduled post (open
   the dashboard to trigger the poller), the Facebook link card, and a real
   publish on each platform.

> **Note on serverless media:** uploaded and AI-generated media are stored in
> **Vercel Blob** in production (persistent public URLs). In local dev they fall
> back to `public/uploads/`. Do not rely on the local filesystem in production —
> serverless filesystems are read-only and ephemeral.

---

## Important Architecture Decisions

- **Demo-mode fallbacks are intentional.** The app runs end-to-end without
  MongoDB or real platform credentials; `connect` can fabricate a demo account,
  `publish` can "succeed" in demo mode, and insights fall back to mock data.
- **Dual-write pattern.** Write to MongoDB, then mirror to `memoryStore`. Reads
  may fall back to `memoryStore` or mock data.
- **LinkedIn publishing** uses the modern Posts API first, with a legacy
  `ugcPosts` fallback. PDF carousels and videos use pre-signed upload URLs —
  never send Authorization/LinkedIn headers to pre-signed URLs.
- **Scheduled publishing is lazy + poller-driven on serverless.** The schedule
  GET route auto-publishes due posts and awaits them (`Promise.allSettled`) so
  Vercel doesn't freeze them mid-publish. The `LiveNotificationPoller` triggers
  it while a dashboard is open. No cron required on the Hobby plan.
- **YouTube community posts are mocked** (the Data API has no community tab).
- **X publishing** goes through Buffer when `BUFFER_API_KEY` is set.
- **Per-route auth** via `getAuthSession()` — there is no global middleware.
- **Theme inconsistency is known** — the sidebar/publish pages use a violet-indigo
  palette while the rest uses teal.

---

## Security Notes

- JWT in an httpOnly cookie (7-day expiry); `JWT_SECRET` must be strong.
- Uploads validate MIME type, extension allowlist, and a 50 MB size limit.
- The cron tick route requires a secret (`Authorization: Bearer` or
  `x-cron-secret`).
- `getJwtSecret()` fails fast in production if `JWT_SECRET` is missing/weak.
- Never commit or log secrets; keep real values out of documentation.
