# CartClinic

**Shopify storefront audits** — lab scores (Google PageSpeed / Lighthouse), real-user signals when available, HTML trust checks, cart/checkout probes, and **AI-generated, copy-paste-ready theme fixes** (Liquid, HTML, CSS).

<img width="1920" height="1080" alt="image" src="https://github.com/user-attachments/assets/32267de1-03b2-4eb4-b6fa-6d0c94fbe8f4" />

Built as a portfolio-grade Next.js app: typed pipeline, Zod-validated reports, and a merchant-focused dashboard (PDF / JSON / Markdown export).

![Next.js](https://img.shields.io/badge/Next.js-16-black)
![TypeScript](https://img.shields.io/badge/TypeScript-5-blue)

---

## Features

- **Four Lighthouse pillars** (performance, accessibility, SEO, best practices) for **mobile + desktop** via PageSpeed Insights v5
- **Weighted headline score** plus pillar subscores and **Core Web Vitals** (LCP, CLS, FCP) from lab data
- **Chrome UX Report** (CrUX) when Google exposes field metrics for the URL or origin
- **HTML heuristics** (title, meta description, H1, canonical, JSON-LD, trust)
- **Site probes**: `/cart`, `/checkout`, `robots.txt`, sitemap (status + redirects)
- **Structured AI pass** (Anthropic): executive summary + exactly **three** fixes with syntax-highlighted snippets
- **Dashboard**: session-stored report, comparison vs last run, collapsible technical tables
- **Exports**: PDF, JSON, Markdown

---

## Tech stack

| Area | Choices |
|------|---------|
| Framework | **Next.js 16** (App Router), React 19, TypeScript |
| Styling | Tailwind CSS 4, shadcn-style UI primitives |
| Validation | **Zod** (reports, AI output normalization) |
| AI | **Vercel AI SDK** + `@ai-sdk/anthropic` |
| Data | PageSpeed Insights API, Firecrawl (scrape) with **fetch fallback** |
| PDF | jsPDF |
| Tests | **Vitest** (scoring, PageSpeed parsing) |

---

## Architecture

```mermaid
flowchart LR
  subgraph client [Browser]
    UI[Landing + Dashboard]
  end
  subgraph api [Next.js API]
    Audit["POST /api/audit"]
  end
  subgraph pipeline [Server pipeline]
    PSI[PageSpeed mobile + desktop]
    Scrape[Firecrawl or fetch HTML]
    HTML[HTML signals]
    Probe[Cart / robots / sitemap]
    AI[Claude structured output]
    Assemble[assembleCartClinicReport]
  end
  UI --> Audit
  Audit --> PSI
  Audit --> Scrape
  Audit --> HTML
  Audit --> Probe
  Audit --> AI
  PSI --> Assemble
  Scrape --> Assemble
  HTML --> Assemble
  Probe --> Assemble
  AI --> Assemble
  Assemble --> UI
```

---

## Prerequisites

- **Node.js 20+** (LTS recommended)
- API keys (see below) — **all server-side only**, never exposed to the client bundle for audit calls

---

## Getting started

```bash
git clone <your-repo-url> cartclinic
cd cartclinic
npm ci
cp .env.example .env.local
# Edit .env.local with real keys
npm run dev
```

Open [http://localhost:3000](http://localhost:3000), enter a **https** storefront URL, run an audit, then open the dashboard.

```bash
npm run build    # production build
npm run start    # run production server
npm run lint
npm test
npm run ci       # lint + test + build (same as CI)
```

---

## Environment variables

Copy [`.env.example`](.env.example) to `.env.local`.

| Variable | Required | Purpose |
|----------|----------|---------|
| `ANTHROPIC_API_KEY` | **Yes** (for AI summary + fixes) | Anthropic API |
| `FIRECRAWL_API_KEY` | **Yes** (or rely on fetch fallback) | Primary scrape; falls back to plain `fetch` if Firecrawl fails |
| `GOOGLE_PAGESPEED_API_KEY` | Recommended | Full Lighthouse lab + CrUX; without it, lab scores are empty but scrape + AI still run |
| `ANTHROPIC_AUDIT_MODEL` | No | Override default Claude model ID |

**Security:** Keep keys in `.env.local` (gitignored). On Vercel, set them as **Environment Variables** for Production / Preview. Do not commit real keys.

---

## Deploying to Vercel

### Preconditions

- **Git host:** Push the project to GitHub, GitLab, or Bitbucket (Vercel imports from Git). If you have no remote yet, create a repository on the host, then run `git remote add origin <repo-url>` and `git push -u origin <your-default-branch>`.
- **Secrets:** Never commit `.env.local`. This repo’s [`.gitignore`](.gitignore) ignores `.env*` except [`.env.example`](.env.example).

### Create the Vercel project

1. Sign in at [vercel.com](https://vercel.com) and choose **Add New → Project**.
2. **Import** your CartClinic repository and connect the Git provider if prompted.
3. Leave the defaults unless you need something custom:
   - **Framework preset:** Next.js (auto-detected).
   - **Build command:** `next build` (see [`package.json`](package.json)).
   - **Output:** handled by Next; no `vercel.json` is required for a standard deploy.
4. Deploy once to create the project; you can add env vars before or after the first build (add them before if the first deploy should be fully functional).

### Environment variables on Vercel

In the Vercel project: **Settings → Environment Variables**, add the same names as [`.env.example`](.env.example). Use your real values from local `.env.local`:

| Variable | Environments | Notes |
|----------|----------------|------|
| `ANTHROPIC_API_KEY` | Production, Preview (and Development if you use `vercel env pull`) | Required for AI summary and fixes |
| `FIRECRAWL_API_KEY` | Same | Scrape path; app can fall back to `fetch` if Firecrawl fails |
| `GOOGLE_PAGESPEED_API_KEY` | Same | Recommended for full Lighthouse + CrUX |
| `ANTHROPIC_AUDIT_MODEL` | Same | Optional model override |

After changing variables, trigger **Redeploy** so serverless functions pick them up. Missing keys often show up as **runtime** errors in **Deployments → [deployment] → Functions**, not as build failures.

### Long-running API routes

[`src/app/api/audit/route.ts`](src/app/api/audit/route.ts) exports `maxDuration = 300` and [`src/app/api/audit-chat/route.ts`](src/app/api/audit-chat/route.ts) exports `maxDuration = 60`. On Vercel, the maximum allowed duration depends on your [plan](https://vercel.com/docs/functions/runtimes#max-duration); upgrade or lower these values if deploys or invocations hit time limits.

### After deploy — smoke test

1. Open the production `*.vercel.app` URL (or your custom domain).
2. Load `/` and `/dashboard`.
3. Run a full audit from the home page; confirm `/api/audit` and (if used) `/api/audit-chat` succeed (browser **Network** tab or Vercel **Functions** logs).

### Custom domain (optional)

**Project → Settings → Domains** — add your domain and set DNS records as Vercel instructs.

---

## Portfolio tips

- Drop a **screenshot** into [`docs/screenshots/`](docs/screenshots/) (e.g. `dashboard.png`) and embed it in this README with `![Dashboard](docs/screenshots/dashboard.png)` once you have one.
- Add your **live demo URL** under the title after you deploy (replace the badge row or add a single line: **Demo:** `https://…`).
- This README is the main “about” surface for recruiters; link it from your resume or LinkedIn featured section.

---

## License

MIT — see [LICENSE](LICENSE).

---

## Acknowledgments

- [Google PageSpeed Insights API](https://developers.google.com/speed/docs/insights/v5/get-started) for Lighthouse category scores and CrUX.
- Shopify merchants test against their own storefront URLs; CartClinic is not affiliated with Shopify Inc.
