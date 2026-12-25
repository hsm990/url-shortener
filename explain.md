# URL Shortener with Analytics — Complete Project Guide

This document explains the whole project in four parts:

1. **Frontend** — every file, how it works, diagrams + AI diagram prompts
2. **Backend** — every file, request flows, cache and click pipeline, diagrams + AI diagram prompts
3. **Full system** — architecture, Redis, PostgreSQL, Docker, environment, diagrams + AI diagram prompts
4. **Security & performance review** — actual issues found in the code, impact, and how to fix them

**Stack:** React 19 + Vite + TypeScript (client) · Node.js + Express 5 + TypeScript + Prisma 7 (server) · PostgreSQL · Redis · Docker Compose.

> Note: the README describes some features that are **not actually wired in the code** (rate limiting, negative caching, delete endpoint, Postgres in Docker Compose, full-stack Dockerfiles). These gaps are listed in Part 4.

---

# Part 1 — Frontend (`client/`)

## 1.1 What the frontend does

A single-page app (SPA) with three screens:

| Route | Page | Purpose |
|---|---|---|
| `/` | `Home` | Paste a URL → create a short link, copy it, show QR, download PDF, open analytics |
| `/stats` and `/stats/:code` | `Stats` | Private analytics dashboard protected by a management token |
| `*` | `NotFound` | 404 page |

Key ideas:

- API calls use **relative paths** (`/api/...`). In development Vite proxies `/api` to `http://localhost:4000` (`vite.config.ts`).
- The management token is never sent as a query string. It lives in the URL **fragment** (`/stats/aB3xK9q#token=...`), which browsers do not send to servers, and is sent in an `Authorization: Bearer` header for stats requests.
- Server state uses **TanStack Query**; charts use **Recharts**; QR uses **qrcode.react**; PDFs dynamically import **jsPDF**.

## 1.2 Folder map

```
client/
├── index.html                  # HTML shell, meta tags, loads main.tsx
├── package.json                # scripts + dependencies
├── vite.config.ts              # React plugin + dev proxy /api -> :4000
├── tsconfig.json / tsconfig.app.json / tsconfig.node.json
├── eslint.config.js
├── public/
│   ├── favicon.svg             # used by index.html
│   └── icons.svg               # unused
└── src/
    ├── main.tsx                # React entry
    ├── App.tsx                 # QueryClient + router
    ├── App.css                 # component/page styles
    ├── index.css               # design tokens, reset, dark mode
    ├── api/
    │   ├── http.ts             # fetch wrapper + ApiError
    │   ├── links.ts            # createLink
    │   └── stats.ts            # fetchStats + types
    ├── pages/
    │   ├── Home.tsx            # create link + result panel
    │   ├── Stats.tsx           # token gate + analytics dashboard
    │   └── NotFound.tsx        # 404
    ├── components/
    │   ├── layout.tsx          # Topbar, Footer, icons
    │   ├── StatCard.tsx        # KPI card
    │   └── BreakdownList.tsx   # ranked list with bars
    ├── lib/
    │   ├── url.ts              # URL normalization/validation
    │   ├── stats-token.ts      # token hash + link input parsing
    │   ├── format.ts           # number/date/relative/region formatting
    │   ├── clipboard.ts        # copy with fallback
    │   └── stats-pdf.ts        # credentials/details PDF
    └── assets/                 # hero.png, react.svg, vite.svg — unused
```

## 1.3 File-by-file

### Shell and tooling

- **`client/index.html`** — HTML shell: `<div id="root">`, title `short. — URL shortener`, description meta, favicon, viewport, light/dark `theme-color` meta tags, loads `/src/main.tsx` as a module.
- **`client/vite.config.ts`** — React plugin + dev server proxy: `/api` → `http://localhost:4000` (`changeOrigin: true`). Because of this, relative `fetch('/api/...')` works in dev. In production the same-origin `/api` path must be routed to the server (reverse proxy) — the code never reads `VITE_API_URL` despite the README mentioning it.
- **`client/package.json`** — scripts: `dev` (Vite), `build` (`tsc -b && vite build`), `lint`, `preview`. Deps: `react`, `react-dom`, `react-router-dom` 7, `@tanstack/react-query` 5, `recharts` 3, `qrcode.react` 4, `jspdf` 4. Dev: Vite 8, TypeScript 6, ESLint 10.
- **`client/tsconfig*.json`, `eslint.config.js`** — standard Vite React-TS project references and flat ESLint config. `tsc -b` runs before build, so type errors fail the build.

### App entry and shell

- **`client/src/main.tsx`** — `createRoot(document.getElementById('root')!)`, renders `<App />` in `<StrictMode>`, imports `index.css`.
- **`client/src/App.tsx`**
  - Creates one `QueryClient` with `queries.retry: false` (errors show immediately).
  - `QueryClientProvider` → `BrowserRouter` → `Routes`:
    - `/` → `Home` (eager)
    - `/stats` and `/stats/:code` → `Stats` via `React.lazy` + `<Suspense fallback={<RouteFallback />}>` (keeps Recharts out of the initial bundle)
    - `*` → `NotFound`
  - `RouteFallback` = spinner + "Loading…".

### API layer

- **`client/src/api/http.ts`**
  - `ApiError extends Error` with `status` (`0` = network error/unexpected empty body).
  - `request<T>(path, init?)`: wraps `fetch`; network failure → `ApiError("Could not reach the server...", 0)`; parses JSON safely (`.json().catch(() => null)`); if `!response.ok` uses server `error.message` or status-based fallback (`429`, `404`, `>=500`, generic); `null` body → error; returns typed data.
- **`client/src/api/links.ts`** — types `CreateLinkPayload { url, alias?, expiresAt? }` and `CreatedLink { code, shortUrl, expiresAt, manageToken }`; `createLink()` → `POST /api/v1/links` with JSON.
- **`client/src/api/stats.ts`** — response types (`StatsLink`, `LinkStats`, `ClickDay`, `BreakdownEntry`); `fetchStats(code, token, days)` → `GET /api/links/:code/stats?days=N` with `Authorization: Bearer <token>`.

### Pages

- **`client/src/pages/Home.tsx`** — link creation page.
  - State: `url`, `alias`, `expiresAt` (datetime-local), `showOptions`, `downloadPdf`, `error`, `result`, `isSubmitting`, `copied` (`'link' | 'token' | null`), `showQr`, input ref, copy timer ref (cleared on unmount).
  - `handleSubmit`: prevents double submit; `normalizeUrl(url)`; validates alias `/^[a-zA-Z0-9_-]{3,32}$/`; parses expiry, must be valid and in the future → ISO string; builds payload (optional fields omitted); `createLink(payload)`; on success `setResult` and optionally `downloadStatsPdf(created)`; on error shows message; focus input on validation failure.
  - `handleCopy('link' | 'token')`: copies `shortUrl` or `manageToken`, shows "Copied" for 1.8 s, cleans timer.
  - UI: hero, form with URL input + Shorten button, collapsible "Custom alias, expiry & PDF" panel, error alert (`role="alert"`, `aria-invalid`), link to `/stats`, result panel (short URL link, Copy, **Open analytics** → `/stats/{code}#token={manageToken}`, Show/Hide QR using `QRCodeSVG`, Copy token, Download PDF, expiry date, "token shown only once" note).
- **`client/src/pages/Stats.tsx`** — token gate + analytics dashboard.
  - Inputs: `code` from `useParams()`; `token = tokenFromHash(location.hash)`; `days` from `?days=` restricted to `7 | 30 | 90 | 365` (default 30).
  - Query: `useQuery({ queryKey: ['stats', code, token, days], queryFn: () => fetchStats(code, token ?? '', days), enabled: Boolean(code && token), staleTime: 30_000 })`.
  - Render states:
    1. no `code` → gate card: enter short link/stats link/code → `parseLinkInput()` → navigate to `/stats/<code>` (+ `#token=` if present).
    2. `code` but no token → gate card: token form → navigate to same path/query with `#token=<value>` (`replace: true`).
    3. pending → spinner panel.
    4. error → `StatsError`: status `400/401/403` = "That token did not work" + token form; `404` = "Link not found"; else generic error + Retry (`refetch`) + link home. (Treating `400` as unauthorized is fragile because other 400s would also show the token form.)
    5. success → `StatsContent`: back link; header with code + clickable original URL + range buttons (update `?days=`); meta row (Active/Inactive badge, Created, Expires, Last click relative); four `StatCard`s (clicks, unique visitors, avg/day, lifetime clicks); Recharts `AreaChart` with gradient + custom `ChartTooltip` (or empty note); five `BreakdownList`s (countries, referrers, browsers, OS, devices); footer notes (bots excluded, UTC days).
  - Internal `TokenForm`, `StatsError`, `StatsContent`, `ChartTooltip` components are defined in the same file.
- **`client/src/pages/NotFound.tsx`** — static 404 card wrapped in `Topbar`/`Footer` with link back home.

### Components

- **`client/src/components/layout.tsx`** — inline SVG `LinkIcon`, `BrandIcon`; `Topbar({ note })` (brand link `short.` + uppercase mono note); `Footer({ children })` with default hints or custom children.
- **`client/src/components/StatCard.tsx`** — presentational card: label, value, optional hint.
- **`client/src/components/BreakdownList.tsx`** — titled list; computes `max` and `total`; each row shows formatted name, count, percentage of total, and a bar whose width is `count / max`; empty state text; optional `formatName`.

### Utilities (`lib/`)

- **`client/src/lib/url.ts`** — `normalizeUrl(raw)`: trim; prepend `https://` if no `scheme://`; reject > 2048 chars; `new URL()`; only `http:`/`https:`; returns canonical `parsed.toString()`.
- **`client/src/lib/stats-token.ts`** — `CODE_PATTERN /^[a-zA-Z0-9_-]{3,32}$/`; `tokenFromHash(hash)` parses `#token=...` via `URLSearchParams`; `statsPath(code, token)` → `/stats/<encoded>#token=<encoded>`; `parseLinkInput(raw)` accepts bare code, short link, or full stats link (http/https only), strips leading `/` and `stats/`, takes first segment, validates code pattern, returns `{ code, token } | null`.
- **`client/src/lib/format.ts`** — cached `Intl` formatters: numbers, average, dates, UTC dates, date-time, short day labels, relative time, region display names; `countryName(code)` (falls back on invalid), `deviceName(value)` maps `DESKTOP/MOBILE/TABLET/BOT/OTHER`.
- **`client/src/lib/clipboard.ts`** — `copyToClipboard(text)`: `navigator.clipboard.writeText` when available, else hidden readonly textarea + `document.execCommand('copy')`; throws on failure.
- **`client/src/lib/stats-pdf.ts`** — `downloadStatsPdf(link)`: dynamic import `jspdf`; builds A4 PDF with Short link, Analytics link (clickable), Management token, Expires, Created, plus "keep private" note; saves `short-link-<code>-details.pdf`. It is a **credentials/details sheet**, not an analytics chart report.

### Styles and assets

- **`client/src/index.css`** — CSS variables in `:root` (colors, shadow, fonts), dark theme via `prefers-color-scheme: dark`, box-sizing reset, base typography.
- **`client/src/App.css`** — ~1150 lines of styles for every page/component (form, result panel, gates, stats grid, chart, breakdown bars, loaders, responsive).
- **`client/public/favicon.svg`** used; **`icons.svg`** and `src/assets/*` unused leftovers.

## 1.4 Frontend diagrams

### A. Component tree and data flow

```mermaid
flowchart TD
  HTML["index.html"] --> MAIN["main.tsx<br/>createRoot + StrictMode"]
  MAIN --> APP["App.tsx"]
  APP --> QC["QueryClientProvider<br/>(retry: false)"]
  QC --> ROUTER["BrowserRouter"]
  ROUTER --> HOME["/ -> Home.tsx"]
  ROUTER --> STATS["/stats and /stats/:code<br/>lazy Stats.tsx + Suspense"]
  ROUTER --> NF["* -> NotFound.tsx"]

  HOME --> L1["lib/url.ts normalizeUrl"]
  HOME --> L2["lib/stats-token.ts statsPath"]
  HOME --> L3["lib/stats-pdf.ts + jsPDF"]
  HOME --> L4["lib/clipboard.ts"]
  HOME --> L5["lib/format.ts"]
  HOME --> C1["components/layout.tsx"]
  HOME --> QR["qrcode.react QRCodeSVG"]
  HOME --> LINKSAPI["api/links.ts createLink"]
  LINKSAPI --> HTTP["api/http.ts request + ApiError"]

  STATS --> STATSAPI["api/stats.ts fetchStats"]
  STATSAPI --> HTTP
  STATS --> SL1["lib/stats-token.ts tokenFromHash / parseLinkInput"]
  STATS --> SL2["lib/format.ts"]
  STATS --> SC1["components/StatCard.tsx"]
  STATS --> SC2["components/BreakdownList.tsx"]
  STATS --> RC["recharts AreaChart"]
  STATS --> SC3["components/layout.tsx"]

  HTTP -->|"fetch /api/...<br/>dev: Vite proxy -> :4000"| API["Express API"]
```

### B. Create-link sequence

```mermaid
sequenceDiagram
  actor U as User
  participant H as Home.tsx
  participant N as lib/url.ts
  participant L as api/links.ts
  participant HTTP as api/http.ts
  participant S as Express API

  U->>H: Paste URL, optional alias/expiry, click Shorten
  H->>N: normalizeUrl(input)
  alt invalid
    N-->>H: throw Error
    H-->>U: validation error
  else valid
    N-->>H: normalized http(s) URL
    H->>H: validate alias regex + future expiry
    H->>L: createLink({ url, alias?, expiresAt? })
    L->>HTTP: request POST /api/v1/links
    HTTP->>S: fetch JSON
    S-->>HTTP: 201 { code, shortUrl, expiresAt, manageToken }
    HTTP-->>H: CreatedLink
    H->>H: setResult(created)
    opt PDF checkbox checked
      H->>H: downloadStatsPdf(created)
    end
    H-->>U: result panel (short URL, QR, copy, analytics link)
  end
```

### C. Stats page state flow

```mermaid
flowchart TD
  A["Open /stats or /stats/:code"] --> B{"code in route?"}
  B -- no --> C["Link/code gate form"]
  C -->|"parseLinkInput() ok"| D["navigate(/stats/:code#token=...)"]
  D --> B
  B -- yes --> E{"token in #hash?"}
  E -- no --> F["Token gate form"]
  F -->|"submit"| G["navigate same URL + #token=..."]
  G --> E
  E -- yes --> H["useQuery fetchStats(code, token, days)<br/>staleTime 30s"]
  H --> I{"query state"}
  I -- pending --> J["Loading spinner"]
  I -- error --> K["StatsError<br/>400/401/403: token gate<br/>404: not found<br/>other: retry"]
  K --> F
  I -- success --> L["StatsContent:<br/>range buttons, StatCards, AreaChart, BreakdownLists"]
  L -->|"range button"| M["update ?days= in URL"] --> H
```

## 1.5 AI prompt — generate frontend diagram

```text
Create a frontend architecture diagram for a URL shortener SPA as valid Mermaid flowchart code.
Use subgraphs and short node labels; output only Mermaid, no prose.

Tech: React 19 + Vite + TypeScript, React Router 7, TanStack Query 5, Recharts, qrcode.react, jsPDF.

Modules:
- index.html -> main.tsx (createRoot + StrictMode) -> App.tsx (QueryClientProvider retry:false + BrowserRouter).
- Routes: "/" -> Home.tsx; "/stats" and "/stats/:code" -> lazy Stats.tsx inside Suspense; "*" -> NotFound.tsx.
- Home.tsx: form with url, optional alias, expiry, PDF checkbox. Uses lib/url.ts normalizeUrl
  (adds https://, http/https only, max 2048 chars), validates alias regex, future expiry.
  Calls api/links.ts createLink -> api/http.ts request (fetch wrapper + ApiError) -> POST /api/v1/links.
  On success shows result (shortUrl, manageToken): copy via lib/clipboard.ts, QR via qrcode.react,
  PDF via lib/stats-pdf.ts (dynamic import jspdf), analytics link /stats/{code}#token={manageToken}
  built by lib/stats-token.ts statsPath. Uses components/layout.tsx and lib/format.ts.
- Stats.tsx: token read from URL fragment via lib/stats-token.ts tokenFromHash; optional link/code gate uses
  parseLinkInput; days from ?days= (7|30|90|365). useQuery ['stats', code, token, days] -> api/stats.ts
  fetchStats -> GET /api/links/:code/stats?days=N with Authorization: Bearer token.
  States: no code gate, no token gate, pending spinner, error StatsError (400/401/403 token, 404 not found, retry),
  success StatsContent: header + range buttons, StatCards, Recharts AreaChart, BreakdownList for countries,
  referrers, browsers, OS, devices.
- Shared: api/http.ts, lib/format.ts, components/StatCard.tsx, components/BreakdownList.tsx, styles index.css/App.css.
- Dev: Vite proxy forwards /api to http://localhost:4000.

Draw arrows labeled with function calls and HTTP requests. Group into subgraphs:
Shell, Pages, API Layer, Lib Utilities, Components, External UI Libraries. Add a title node.
```

---

# Part 2 — Backend (`server/`)

## 2.1 Architecture and layering

```
request
  └─> app.ts (helmet, json, cors, health, routers)
        └─> route (routes/*.route.ts)
              └─> middleware (authorizeLink, validateBody)
                    └─> controller (modules/*/controller.ts)   HTTP in/out only
                          └─> service (modules/*/service.ts)   business logic
                                └─> repository (modules/*/repository.ts)  DB access
                                      ├─> Prisma -> PostgreSQL
                                      └─> Redis (cache/service.ts, clicks/buffer.ts, clicks/worker.ts)
```

- Express 5 forwards rejected promises from async handlers to the error middleware automatically, so `asyncHandler.ts` is not needed (kept commented as a learning note).
- Errors are JSON `{ error: { message, status } }`; success responses are plain objects.
- The **redirect hot path** `GET /:code`: Redis cache-aside → PostgreSQL fallback → `302` redirect → click recorded asynchronously **after** the response.

## 2.2 Folder map

```
server/
├── package.json
├── tsconfig.json
├── prisma7.config.ts
├── .env                       # local secrets (gitignored)
├── prisma/
│   ├── schema.prisma          # Link + Click models
│   └── migrations/
│       ├── 20261129095903_test/                # creates Test table
│       ├── 20261129225748_add_database_schema/ # enum + Link + Click, drops Test
│       └── migration_lock.toml
├── .agents / .claude / .windsurf + skills-lock.json   # AI tooling docs, not app code
└── src/
    ├── server.ts              # startup, listen, click flusher, graceful shutdown
    ├── app.ts                 # express app + middleware + routes
    ├── config/
    │   ├── env.ts             # Zod-validated environment
    │   ├── prisma.ts          # PrismaClient with PrismaPg adapter
    │   └── redis.ts           # ioredis client
    ├── common/
    │   ├── appError.ts        # operational error class
    │   ├── httpsStatus.ts     # "success" | "fail" | "error"
    │   ├── validate.ts        # validateBody middleware (Zod)
    │   ├── asyncHandler.ts    # commented educational file, unused
    │   └── rateLimite.ts      # express-rate-limit factory, UNUSED
    ├── middleware/
    │   └── error.middleware.ts
    ├── shared/utils/
    │   └── prisma-errors.ts   # P2002 unique violation helper
    ├── modules/
    │   ├── cache/service.ts       # Redis cache-aside helpers
    │   ├── links/                 # create link + auth middleware
    │   │   ├── schema.ts
    │   │   ├── controller.ts
    │   │   ├── service.ts
    │   │   ├── repository.ts
    │   │   └── authorize.ts
    │   ├── redirect/              # GET /:code
    │   │   ├── controller.ts
    │   │   └── service.ts
    │   ├── clicks/                # click analytics pipeline
    │   │   ├── service.ts         # UA / GeoIP / referrer / visitor hash
    │   │   ├── buffer.ts          # Redis list buffer
    │   │   ├── worker.ts          # periodic batch flush
    │   │   └── repository.ts      # DB writes
    │   └── stats/                 # analytics queries
    │       ├── schema.ts
    │       ├── controller.ts
    │       ├── service.ts
    │       └── repository.ts
    ├── routes/
    │   ├── links.route.ts
    │   ├── stats.route.ts
    │   └── redirect.route.ts
    └── generated/prisma/*         # generated Prisma 7 client (do not edit)
```

## 2.3 File-by-file

### Root config

- **`server/package.json`** — ESM (`"type": "module"`). Scripts: `dev` (`tsx watch src/server.ts`), `test` (placeholder error). No build/start script yet.
  - `express` 5, `helmet`, `cors`, `express-rate-limit` + `rate-limit-redis` (installed, **not used**), `ioredis`, `zod`, `dotenv`, `ua-parser-js`, `isbot`, `geoip-lite`, `nanoid` (installed, unused — codes use `crypto.randomInt`), `prisma` + `@prisma/client` + `@prisma/adapter-pg` + `pg`.
- **`server/tsconfig.json`** — `module: nodenext`, `target: esnext`, `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `verbatimModuleSyntax`, `isolatedModules`, `skipLibCheck`. `rootDir`/`outDir` not configured (no production emit setup yet).
- **`server/prisma7.config.ts`** — Prisma 7 config: loads dotenv, schema path `prisma/schema.prisma`, migrations path `prisma/migrations`, datasource URL from `process.env.DATABASE_URL`.

### Database schema and migrations

- **`server/prisma/schema.prisma`**
  - `generator client`: new Prisma `prisma-client` generator → outputs TypeScript to `../src/generated/prisma`.
  - `datasource db`: PostgreSQL (URL supplied by `prisma7.config.ts`).
  - `enum device_type`: `DESKTOP`, `MOBILE`, `TABLET`, `BOT`, `OTHER`.
  - `model Link`: `id` UUID PK (internal), `code` unique `VarChar(32)` (public code/alias), `long_url` TEXT, `is_custom_alias` bool, `is_active` bool default true, `expires_at` nullable timestamptz, `click_count` int default 0 (denormalized, non-bot), `last_clicked_at` nullable timestamptz, `manage_token_hash` `VarChar(64)` (SHA-256 hex), `owner_id` int? (reserved for future accounts, unused), `created_at`, `updated_at`, relation `click Click[]`, index on `owner_id` (unused).
  - `model Click`: `id` UUID PK, `link_id` FK → `Link.id` with `onDelete: Cascade`, `clicked_at` timestamptz default now, `country` `Char(2)?`, `device_type` enum default OTHER, `browser` `VarChar(50)?`, `os` `VarChar(50)?`, `referrer_domain` `VarChar(255)?`, `visitor_hash` `Char(64)`, `is_bot` bool default false, composite index `(link_id, clicked_at)` for analytics range queries.
- **`server/prisma/migrations/20261129095903_test/`** — early `Test` table.
- **`server/prisma/migrations/20261129225748_add_database_schema/`** — creates enum, `Link`, `Click`, unique code index, owner index, composite click index, FK cascade; drops `Test` (destructive warning in header).
- **`server/prisma/migrations/migration_lock.toml`** — provider lock file.
- **`server/src/generated/prisma/*`** — generated client (`client.ts`, `models/Link.ts`, `models/Click.ts`, enums, namespace, browser build). Not hand-written; regenerate with `npx prisma generate`. Committed to git even though `server/.gitignore` has `/generated/prisma` (wrong path — real path is `src/generated/prisma`).

### Config

- **`server/src/config/env.ts`** — Zod schema parsed at import time: `PORT` coerced number default 3000 (`.env.example` uses 4000), `DATABASE_URL`, `REDIS_URL` non-empty, `BASE_URL` URL, `CLIENT_ORIGIN` URL (validated but unused), `CACHE_TTL_SECONDS` default 3600, `VISITOR_HASH_SECRET` min 32, `CACHE_ENABLED` `"true"|"false"` → boolean (default true). Fails fast. `NODE_ENV` is not in the schema.
- **`server/src/config/prisma.ts`** — creates `PrismaPg` adapter from `@prisma/adapter-pg` with `process.env.DATABASE_URL!` and exports one `PrismaClient` (Prisma 7 driver-adapter mode using `pg` pool). Reads env directly instead of `env.ts`.
- **`server/src/config/redis.ts`** — one shared ioredis client from `env.REDIS_URL` with `maxRetriesPerRequest: 1` and `enableOfflineQueue: false` → commands fail fast when Redis is down so the app can fall back; error listener logs messages.

### Common helpers and middleware

- **`server/src/common/appError.ts`** — `appError extends Error` with `statusCode`, `isOperational = true`, `statusText` (type `httpsStatus`), captures stack. `statusText` has no default in the constructor; all current callers pass 3 args.
- **`server/src/common/httpsStatus.ts`** — constants `SUCCESS = "success"`, `FAIL = "fail"`, `ERROR = "error"` and union type `httpsStatus`.
- **`server/src/common/validate.ts`** — `validateBody(schema)` middleware: `schema.safeParse(req.body ?? {})`; failure → `next(result.error)` (ZodError); success → replace `req.body` with parsed data (strips unknown keys) → `next()`.
- **`server/src/common/asyncHandler.ts`** — commented-out async wrapper example; note says Express 5 doesn't need it. Unused.
- **`server/src/common/rateLimite.ts`** — factory returning `express-rate-limit` middleware (10-minute window, `max: 5`, JSON error message). Uses default in-memory store (not Redis). **Not imported anywhere.**
- **`server/src/middleware/error.middleware.ts`** — logs error; `err instanceof appError` → respond `err.statusCode` with `{ error: { message, status } }`; everything else → `500 { error: { message: "Something went wrong" } }`. ZodErrors and JSON parse errors currently fall into the 500 branch.
- **`server/src/shared/utils/prisma-errors.ts`** — `isUniqueViolation(error)`: true for `PrismaClientKnownRequestError` with code `P2002`.

### Modules

- **`server/src/modules/cache/service.ts`** — cache-aside helpers.
  - Types `CachedLink { linkId, longUrl, expiresAt }`, `CacheLookup = hit | missing | miss`.
  - Keys `link:{code}` (JSON) and `link:{code}:missing`; `MISSING_TTL_SECONDS = 60`.
  - `getLink(code)`: returns `miss` if cache disabled; `MGET` both keys; JSON → `hit`; sentinel → `missing`; else `miss`; Redis error → log + `miss`.
  - `setLink(code, link)`: TTL = `CACHE_TTL_SECONDS` reduced to seconds until `expiresAt`; skips if already expired; `SET ... EX ttl`; swallows Redis errors.
  - `setMissing(code)`: `SET link:{code}:missing "1" EX 60` — **never called**.
  - `invalidate(code)`: `DEL` both keys — **never called**.
- **`server/src/modules/links/schema.ts`** — Zod `createLinkSchema`: `url` trimmed 1..2048 and must parse as `http:`/`https:`; `alias` trimmed regex `^[a-zA-Z0-9_-]{3,32}$` optional; `expiresAt` `z.coerce.date()` must be future, optional. Exports `CreateLinkInput`.
- **`server/src/modules/links/service.ts`**
  - `BASE62`, `CODE_LENGTH = 7`, `MAX_CODE_ATTEMPTS = 5`; reserved codes: `api`, `admin`, `login`, `logout`, `stats`, `health`, `static`, `assets`, `favicon.ico`, `robots.txt`.
  - `generateCode()`: 7 base62 chars via `crypto.randomInt`; `generateToken()`: 32 random bytes base64url (256-bit); `hashToken()`: SHA-256 hex; `tokenMatchesHash()`: `timingSafeEqual` on equal-length hex buffers; `buildShortUrl(code)`: `BASE_URL` + `/` + code.
  - `createLink(input)`: generates token + hash; if alias → reserved check (case-insensitive) throws `appError(..., 404, FAIL)`, then insert; P2002 unique violation → same 404 error (should be 409). Else random code loop up to 5 attempts, retrying only on P2002. Returns `{ code, shortUrl, expiresAt, manageToken }` — raw token returned once, only hash stored.
- **`server/src/modules/links/repository.ts`** — `create(data)` selects `code`, `long_url`, `expires_at`, `created_at`; `findByCode(code)` → `findUnique`.
- **`server/src/modules/links/controller.ts`** — `createLinks`: calls service, sets `Cache-Control: no-store`, returns `201` JSON.
- **`server/src/modules/links/authorize.ts`** — middleware: parse `Authorization` requiring `Bearer <token>` (missing → `400 FAIL`), load link by `req.params.code` (missing → `404`), `tokenMatchesHash` (mismatch → `403`), store full Link in `res.locals.link`, `next()`. Exports `AuthorizedLink` type.
- **`server/src/modules/redirect/service.ts`** — `resolve(code)`: regex `/^[a-zA-Z0-9_-]{3,32}$/` else 404; cache `getLink`: `missing` → 404; `hit` → expiry check (expired → 400) → return `{ linkId, longUrl }`; `miss` → DB `findByCode`: null → 404 (**does not call `setMissing`**), `!is_active` → 400, expired → 400, else `setLink` cache and return.
- **`server/src/modules/redirect/controller.ts`** — `redirectToLink`: resolves, sets `Cache-Control: no-store`, `res.redirect(302, target.longUrl)`, returns early on `HEAD`, then fire-and-forget `void clicksService.record({ linkId, ip: req.ip, userAgent, referer })` after response.
- **`server/src/modules/clicks/service.ts`**
  - `normalizeIp` strips `::ffff:`; `visitorHash(ip, ua)` = HMAC-SHA256 with key `${VISITOR_HASH_SECRET}:${YYYY-MM-DD}` over `${ip}|${userAgent}` → 64 hex (daily rotation).
  - `referrerDomain(referer)`: URL hostname, strip `www.`, slice 255; invalid → null.
  - `deviceTypeFrom(uaType, bot, hasUa)`: BOT, OTHER (no UA), MOBILE, TABLET, DESKTOP (parser undefined), else OTHER.
  - `record(input)`: parse UA (`UAParser`), `bot = hasUa && isbot(userAgent)`; build event with `country = geoip.lookup(ip)?.country ?? null`, browser/os (max 50), referrer domain, visitor hash, `clickedAt` ISO; try `clicksBuffer.enqueue(event)`, on failure log and `clicksRepository.record(event)`; outer catch logs and swallows so redirects never fail.
- **`server/src/modules/clicks/buffer.ts`** — `CLICK_BUFFER_KEY = "clicks:buffer"`, `MAX_BUFFER_SIZE = 100_000`; `enqueue`: `MULTI` → `RPUSH` JSON → `LTRIM -100000 -1` (keep newest 100k) → `EXEC`.
- **`server/src/modules/clicks/worker.ts`** — `FLUSH_INTERVAL_MS = 3000`, `BATCH_SIZE = 500`, `MAX_BATCHES_PER_RUN = 20`. `flushOnce`: `LPOP key 500`, JSON parse (malformed dropped), `recordBatch(events)`; on DB failure `RPUSH` raw batch to tail and return false; returns `raw.length === BATCH_SIZE`. `flushClicks`: `flushing` re-entrancy guard, up to 20 batches. `startClickFlusher` sets interval; `stopClickFlusher` clears interval and flushes once.
- **`server/src/modules/clicks/repository.ts`** — `record(data)`: create Click; if not bot, transaction also increments Link `click_count` and sets `last_clicked_at`. `recordBatch(events)`: unique link ids → `findMany` existing links → filter invalid; aggregate non-bot counts + max clickedAt per link; transaction `click.createMany(valid)` + per-link `link.update` (`click_count increment`, `last_clicked_at = last`).

- **`server/src/modules/stats/schema.ts`** — `statsQuerySchema`: `days` coerced int 1..365 default 30.
- **`server/src/modules/stats/controller.ts`** — `getStats`: `statsQuerySchema.parse(req.query)` (ZodError currently → 500), reads `res.locals.link`, sets `Cache-Control: no-store`, returns `statsService.get(link, days)`.
- **`server/src/modules/stats/service.ts`** — `startOfRange(days)`: UTC midnight today minus `days - 1`; `fillDays`: zero-fill each UTC day; `label(fallback)`: maps `{value,count}` → `{name,count}` with fallbacks Unknown/Other/Direct; `get(link, days)`: runs 7 repo queries in `Promise.all`, returns `{ link: { code, longUrl, isActive, expiresAt, createdAt, lastClickedAt, totalClicks }, range: { days, since }, clicks, uniqueVisitors, clicksByDay, countries, devices, browsers, os, referrers }`.
- **`server/src/modules/stats/repository.ts`** — raw SQL, all exclude bots (`is_bot = false`):
  - `summary(linkId, since)`: `COUNT(*)::int AS clicks, COUNT(DISTINCT visitor_hash)::int AS visitors`.
  - `clicksByDay(linkId, since)`: `to_char((clicked_at AT TIME ZONE 'UTC')::date, 'YYYY-MM-DD') AS day, COUNT(*)::int`, grouped and ordered by day.
  - `breakdown(linkId, since, column, limit = 10)`: selects `"<column>"::text`, counts, groups, orders by count desc limit 10. `column` is a TypeScript union (`country | device_type | browser | os | referrer_domain`) injected via `Prisma.raw`; all values are parameterized by the tagged template → safe because column is never user input.

### Routes and app wiring

- **`server/src/routes/links.route.ts`** — `POST /` → `validateBody(createLinkSchema)` → `createLinks`. Mounted at `/api/v1/links`.
- **`server/src/routes/stats.route.ts`** — `GET /:code/stats` → `authorizeLink` → `getStats`. Mounted at `/api/links`.
- **`server/src/routes/redirect.route.ts`** — `GET /:code` → `redirectToLink`. Mounted at root **after** API routers.
- **`server/src/app.ts`** — `helmet()` → `express.json()` (100 KB default) → `cors({ origin: NODE_ENV === "production" ? process.env.BASE_URL : "*", credentials: true })` → `GET /api/v1/health` (`SELECT 1`, PostgreSQL only) → mount `linksRouter` at `/api/v1/links`, `statsRouter` at `/api/links`, then `redirectRouter` → `errorMiddleware` last.
- **`server/src/server.ts`** — imports `dotenv/config` first, then prisma/redis/env/app/worker. `main()`: `prisma.$connect()`; `app.listen(env.PORT)`; `startClickFlusher()`; SIGINT/SIGTERM handler with shutdown guard, 10 s force-exit timer, `server.close()` + `server.closeIdleConnections()` (not awaited), `stopClickFlusher()`, `redis.quit()`, `prisma.$disconnect()`, exit 0. Startup errors log and exit 1.

## 2.4 Actual API surface

| Method | Path | Auth | Handler | Notes |
|---|---|---|---|---|
| `POST` | `/api/v1/links` | none (no rate limit) | `links/createLinks` | `{ url, alias?, expiresAt? }` → `201 { code, shortUrl, expiresAt, manageToken }` |
| `GET` | `/api/links/:code/stats?days=N` | `Authorization: Bearer <manageToken>` | `stats/getStats` | Analytics JSON; `days` 1..365 |
| `GET` | `/api/v1/health` | none | inline in `app.ts` | Checks PostgreSQL only |
| `GET` | `/:code` | none | `redirect/redirectToLink` | `302` to `long_url`; click recorded after response |

Actual status codes: `201`, `302`, `400` (missing token, expired/inactive link), `403` (wrong token), `404` (unknown code, alias taken, reserved alias), `500` (unhandled, Zod, invalid JSON).

README-documented but **not implemented**: `GET /api/links/:code`, `DELETE /api/links/:code`, `/api/health` (actual `/api/v1/health`), `409`/`410`, rate limiting.

## 2.5 Backend flows

- **Create link:** `express.json` → `validateBody` (invalid ZodError → error middleware → 500) → controller → service: token + hash → custom alias (reserved/collision check) or random 7-char code (≤5 retries) → `201` with raw token once.
- **Redirect hot path:** regex check → `MGET` cache (hit/missing/miss) → DB fallback → expiry/active checks → `SET EX` cache → `302 no-store` → detached click recording (UA parse, bot check, GeoIP, HMAC) → `RPUSH clicks:buffer` (or direct DB on Redis failure).
- **Click pipeline:** worker every 3 s pops 500/batch (≤20 batches); validates links exist, aggregates per-link non-bot counters, one transaction `createMany` + counter updates; DB failure requeues raw batch at tail; graceful shutdown flushes once.
- **Stats:** `authorizeLink` (Bearer → load link → timing-safe hash compare) → Zod `days` → 7 parallel SQL queries → zero-filled days → JSON.
- **Errors:** thrown `appError` reaches error middleware; click-recording errors are swallowed/logged and never affect redirects.

## 2.6 Backend diagrams

### A. Layers and modules

```mermaid
flowchart TB
  REQ["HTTP request"] --> MW["app.ts: helmet + express.json + cors"]
  MW --> ROUTES["Routes"]
  ROUTES --> R1["POST /api/v1/links"]
  ROUTES --> R2["GET /api/links/:code/stats"]
  ROUTES --> R3["GET /:code (redirect)"]
  ROUTES -. "thrown errors" .-> ERR["error.middleware.ts"]

  R1 --> VAL["validateBody (Zod)"] --> C1["links/controller"] --> S1["links/service<br/>code + token generation"] --> RP1["links/repository"] --> PG[("PostgreSQL<br/>Link, Click")]
  R2 --> AUTH["links/authorize<br/>Bearer token check"] --> C2["stats/controller"] --> S2["stats/service<br/>range + zero-fill"] --> RP2["stats/repository<br/>raw SQL"] --> PG
  R3 --> C3["redirect/controller"] --> S3["redirect/service<br/>resolve + expiry checks"] --> S5["cache/service"] --> RD[("Redis<br/>link:{code}<br/>clicks:buffer")]
  S3 --> RP1
  C3 -. "after 302 response" .-> S4["clicks/service<br/>UA, GeoIP, isbot, HMAC"] --> BUF["clicks/buffer<br/>RPUSH + LTRIM"] --> RD
  S4 -. "fallback if Redis down" .-> RP3["clicks/repository"] --> PG
  BUF --> WK["clicks/worker<br/>flush every 3s"] --> RP3
  S1 --> RD
```

### B. Create-link sequence

```mermaid
sequenceDiagram
  actor U as Client
  participant R as POST /api/v1/links
  participant V as validateBody(Zod)
  participant C as links/controller
  participant S as links/service
  participant DB as PostgreSQL
  participant E as error.middleware

  U->>R: { url, alias?, expiresAt? }
  R->>V: safeParse(req.body)
  alt invalid body
    V->>E: next(ZodError)
    E-->>U: 500 "Something went wrong" (bug, should be 400)
  else valid
    V->>C: req.body = parsed data
    C->>S: createLink(input)
    S->>S: generateToken() + hashToken()
    alt custom alias
      S->>S: check RESERVED_CODES (reserved -> 404)
      S->>DB: link.create({ code: alias, manage_token_hash, ... })
      alt P2002
        S-->>C: throw 404 "alias not available" (should be 409)
      end
    else random code
      loop up to 5 attempts
        S->>DB: link.create({ code: generateCode(), ... })
      end
    end
    DB-->>S: created link
    S-->>C: { code, shortUrl, expiresAt, manageToken }
    C-->>U: 201 + Cache-Control: no-store
  end
```

### C. Redirect sequence (cache hit / miss)

```mermaid
sequenceDiagram
  actor V as Visitor
  participant RC as redirect/controller
  participant RS as redirect/service
  participant CS as cache/service
  participant RD as Redis
  participant DB as PostgreSQL
  participant CL as clicks/service
  participant W as clicks/worker

  V->>RC: GET /:code
  RC->>RS: resolve(code)
  RS->>RS: regex check (bad -> 404)
  RS->>CS: getLink(code)
  CS->>RD: MGET link:{code} link:{code}:missing
  alt cache hit
    RD-->>CS: JSON link
    RS->>RS: check expiresAt
  else negative hit
    RD-->>CS: sentinel
    CS-->>RS: missing -> 404
  else miss or Redis error
    RD-->>CS: nil or error
    CS-->>RS: miss
    RS->>DB: findByCode(code)
    alt not found
      DB-->>RS: null -> 404 (setMissing NOT called)
    else inactive / expired
      DB-->>RS: link -> 400
    else active
      RS->>CS: setLink(code, link)
      CS->>RD: SET link:{code} JSON EX min(TTL, time-to-expiry)
    end
  end
  RS-->>RC: { linkId, longUrl }
  RC-->>V: 302 Location: longUrl, Cache-Control: no-store
  Note over RC,CL: after response (HEAD skipped)
  RC--)CL: record({ linkId, ip, userAgent, referer })
  CL->>CL: UAParser + isbot + geoip + HMAC visitor hash
  CL--)RD: MULTI RPUSH clicks:buffer JSON + LTRIM -100000 -1
  Note over RD,W: every 3 seconds
  W->>RD: LPOP clicks:buffer 500
  W->>DB: transaction createMany clicks + update Link counters
  alt DB failure
    W->>RD: RPUSH raw batch back to tail
  end
```

### D. Stats request sequence

```mermaid
sequenceDiagram
  actor U as Stats page
  participant R as GET /api/links/:code/stats
  participant A as authorizeLink
  participant C as stats/controller
  participant S as stats/service
  participant DB as PostgreSQL

  U->>R: Authorization: Bearer token, ?days=30
  R->>A: middleware
  A->>DB: findByCode(code)
  alt no token
    A-->>U: 400 "Management token required"
  else link missing
    A-->>U: 404 "Link not found"
  else wrong token
    A-->>U: 403 "Invalid management token"
  else ok
    A->>C: res.locals.link = link
    C->>C: statsQuerySchema.parse(req.query) (bad -> 500)
    C->>S: get(link, days)
    par 7 parallel queries
      S->>DB: summary COUNT + COUNT DISTINCT visitor_hash
      S->>DB: clicksByDay UTC date groups
      S->>DB: breakdown country / device_type / browser / os / referrer_domain
    end
    S->>S: fillDays() zero-fill + label()
    S-->>C: LinkStats
    C-->>U: 200 JSON (Cache-Control: no-store)
  end
```

## 2.7 AI prompt — generate backend diagram

```text
Create a backend architecture and request-flow diagram for a TypeScript URL shortener API.
Output valid Mermaid only. Include one flowchart and three sequence diagrams, each in its own block.

STACK: Node.js, Express 5, TypeScript, Prisma 7 (pg adapter), PostgreSQL, Redis (ioredis).

FLOWCHART (layers):
Routes -> Middleware -> Controllers -> Services -> Repositories -> PostgreSQL / Redis.
- app.ts: helmet, express.json, cors, GET /api/v1/health (SELECT 1), mount links routes at
  /api/v1/links (POST /), stats routes at /api/links (GET /:code/stats), redirect at / (GET /:code),
  error middleware last.
- links module: schema.ts (Zod: http/https url max 2048, alias regex 3-32, future expiresAt),
  controller, service (7-char base62 random code, 5 retries on collision, reserved codes,
  32-byte base64url manage token stored as SHA-256 hash, timingSafeEqual, raw token returned once),
  repository, authorize middleware (Bearer token -> find link -> compare hash -> res.locals.link).
- redirect module: controller resolves code, Cache-Control no-store, 302, skips HEAD,
  fire-and-forget click record after response; service regex-checks code, cache getLink
  (hit/missing/miss), DB fallback, checks is_active + expires_at, cache setLink.
- cache service: keys link:{code} (JSON linkId/longUrl/expiresAt, TTL capped by expiry) and
  link:{code}:missing (60s sentinel, currently never written); setMissing and invalidate unused.
- clicks module: service enriches click (UAParser, isbot, geoip-lite, referrer domain,
  daily HMAC visitor hash), enqueues to Redis list clicks:buffer (MULTI RPUSH + LTRIM 100k),
  falls back to direct DB insert if Redis fails; worker every 3s LPOP 500 (max 20 batches/run),
  repository.recordBatch validates link ids, aggregates non-bot per-link counters, transaction
  createMany Click + update Link click_count/last_clicked_at, requeues batch on DB failure.
- stats module: controller parses days 1..365; service computes UTC range, zero-fills days;
  repository runs 7 parallel raw SQL queries (summary COUNT + COUNT DISTINCT visitor_hash,
  clicksByDay, breakdowns country/device_type/browser/os/referrer_domain) filtering is_bot=false.
- database: Link(id uuid, code unique, long_url, is_active, expires_at, click_count,
  last_clicked_at, manage_token_hash) and Click(id uuid, link_id FK cascade, clicked_at, country,
  device_type enum, browser, os, referrer_domain, visitor_hash, is_bot), index (link_id, clicked_at).

SEQUENCE 1: POST /api/v1/links validation, token hashing, alias/random code insertion, 201.
SEQUENCE 2: GET /:code with cache hit, negative hit, cache miss + DB fallback + cache fill,
  302 response, then detached click recording -> Redis buffer -> worker flush -> Postgres.
SEQUENCE 3: GET /api/links/:code/stats with Bearer auth middleware and 7 parallel SQL queries.

Use subgraphs, short labels, consistent styling, and a title node.
```

---

# Part 3 — Full System Design

## 3.1 System overview

```mermaid
flowchart LR
  subgraph Users
    U1["Link owner (browser)"]
    U2["Visitor (browser / preview)"]
  end

  subgraph Frontend["React SPA (Vite build)"]
    HOME["Home page<br/>create link"]
    STATS["Stats page<br/>token-gated analytics"]
  end

  subgraph Backend["Node.js + Express API (single process currently)"]
    API["HTTP layer<br/>helmet, cors, json, routes"]
    REDIR["Redirect hot path<br/>GET /:code"]
    CACHE["Cache service<br/>cache-aside"]
    CLICKS["Click service<br/>UA + GeoIP + bot + HMAC"]
    WORKER["In-process click worker<br/>every 3s batch flush"]
    STATSVC["Stats service<br/>7 parallel SQL queries"]
  end

  subgraph Data
    REDIS[("Redis 7<br/>link:{code} cache<br/>clicks:buffer list")]
    PG[("PostgreSQL<br/>Link + Click tables")]
  end

  U1 -->|"SPA assets"| HOME
  U1 -->|"view analytics"| STATS
  HOME -->|"POST /api/v1/links"| API
  STATS -->|"GET /api/links/:code/stats<br/>Bearer token"| API
  U2 -->|"GET /:code"| REDIR
  API --- REDIR
  REDIR --> CACHE
  CACHE -->|"MGET / SET EX / DEL"| REDIS
  CACHE -->|"fallback on miss/error"| PG
  REDIR -->|"302 Location longUrl"| U2
  REDIR -. "after response" .-> CLICKS
  CLICKS -->|"MULTI RPUSH + LTRIM"| REDIS
  CLICKS -. "fallback direct insert" .-> PG
  WORKER -->|"LPOP batch 500"| REDIS
  WORKER -->|"transaction createMany + update"| PG
  API --> STATSVC
  STATSVC --> PG
```

## 3.2 Components and responsibilities

| Component | Responsibility | Key files |
|---|---|---|
| React SPA | Create links, QR/PDF, token-gated analytics | `client/src/**` |
| Express API | HTTP, validation, auth, redirect | `server/src/app.ts`, `routes/`, `modules/` |
| Redis cache | Cache `link:{code}` JSON with TTL | `modules/cache/service.ts` |
| Redis buffer | Queue click events in `clicks:buffer` | `modules/clicks/buffer.ts` |
| Click worker | Flush click events in batches every 3 s | `modules/clicks/worker.ts` |
| PostgreSQL | Durable `Link` + `Click` rows, counters | `prisma/schema.prisma`, `modules/*/repository.ts` |
| Docker Compose | Currently starts only Redis 7 Alpine | `docker-compose.yml` |

## 3.3 End-to-end flows

### Create link
1. Browser → `POST /api/v1/links { url, alias?, expiresAt? }`.
2. Zod validates (http/https only, max 2048, alias regex, future expiry).
3. Generate 256-bit management token → store only SHA-256 hash on Link.
4. Custom alias (reserved check + unique constraint) or random 7-char base62 code (≤5 collision retries).
5. Return `201 { code, shortUrl, expiresAt, manageToken }` with `Cache-Control: no-store`. Token never retrievable again.
6. Cache is not populated at creation — first redirect fills it.

### Redirect (hot path)
1. `GET /:code` → format check → Redis `MGET link:{code} link:{code}:missing`.
2. Hit → expiry check → `302`.
3. Miss → PostgreSQL lookup → 404/400 on missing/inactive/expired, else `SET EX` with TTL = `min(CACHE_TTL_SECONDS, time until expiry)` → `302`.
4. `Cache-Control: no-store` so browsers don't skip click counting (compared with 301).
5. After response: build click event and push JSON to `clicks:buffer` (RPUSH + LTRIM 100k in MULTI).

### Analytics
1. Owner opens `/stats/<code>#token=<token>`.
2. Client calls `GET /api/links/:code/stats?days=N` with `Authorization: Bearer <token>`.
3. Server loads Link and compares SHA-256(token) with stored hash via `timingSafeEqual`.
4. 7 parallel SQL queries filtering `link_id`, `clicked_at >= since`, `is_bot = false`; response includes metadata, range, totals, zero-filled days, top-10 breakdowns.

### Click write pipeline
1. Clicks accumulate in Redis list `clicks:buffer` (newest 100k).
2. Worker every 3 s: `LPOP 500`, up to 20 batches per run.
3. Batch: verify links exist → aggregate per-link non-bot counters → one transaction: `createMany` Click + update Link `click_count` / `last_clicked_at`.
4. DB failure → raw batch pushed back to tail, retried next run (at-least-once, with caveats in Part 4).
5. Graceful shutdown flushes once more.

### Failure modes

| Failure | Behavior |
|---|---|
| Redis down | Cache errors treated as misses → DB serves redirects (slower). Click enqueue fails → direct single-row DB insert per click. App stays available. |
| PostgreSQL down | Cached redirects still work. Cache misses, link creation, stats, health fail. Worker requeues batches; buffer grows to 100k cap. |
| API process crash | Buffered clicks in Redis remain for next process. Events not yet pushed to Redis are lost. |
| Redis crash/restart | **All buffered clicks lost** (no persistence/volume in compose). Cache refills on demand. |
| Worker DB failure | Batch requeued at tail → possible `last_clicked_at` regression and duplicate risk on ambiguous commit. |
| Expired link | Expiry checked on DB read and cache hit; cache TTL capped at expiry. Expired rows stay in DB forever. |

## 3.4 Redis deep dive

Redis serves two very different jobs: **hot read cache** and **click write buffer**.

| Key | Type | Value | TTL | Commands | Status |
|---|---|---|---|---|---|
| `link:{code}` | string (JSON) | `{ linkId, longUrl, expiresAt }` | `min(CACHE_TTL_SECONDS, seconds until expiry)` | `SET ... EX`; read with `MGET` | Active |
| `link:{code}:missing` | string | `"1"` | 60 s | `SET ... EX`; read with `MGET`; `DEL` | **Defined, never written** |
| `clicks:buffer` | list | JSON click events | none (capped by LTRIM) | `MULTI RPUSH + LTRIM -100000 -1`; worker `LPOP key 500`; requeue `RPUSH` | Active |
| rate-limit keys | string | counters | window | `rate-limit-redis` | Installed, unused |

- Cache-aside keeps read-heavy redirects fast and the DB free for analytics.
- Cache is **fail-open**: any Redis error is caught, logged, treated as a miss.
- TTL is capped by link expiry; hits also re-check `expiresAt`.
- Key files: `server/src/modules/cache/service.ts`, `server/src/modules/clicks/buffer.ts`, `server/src/config/redis.ts`.

## 3.5 PostgreSQL deep dive

```mermaid
erDiagram
  Link ||--o{ Click : "has (onDelete Cascade)"
  Link {
    string id PK "uuid"
    string code UK "varchar(32) public code/alias"
    string long_url "target URL"
    boolean is_custom_alias "default false"
    boolean is_active "default true"
    datetime expires_at "nullable timestamptz"
    int click_count "denormalized non-bot count"
    datetime last_clicked_at "nullable timestamptz"
    string manage_token_hash "char(64) SHA-256 hex"
    int owner_id "nullable, reserved unused"
    datetime created_at "timestamptz"
    datetime updated_at "timestamptz"
  }
  Click {
    string id PK "uuid"
    string link_id FK "references Link.id"
    datetime clicked_at "timestamptz default now"
    string country "char(2) nullable"
    string device_type "enum DESKTOP MOBILE TABLET BOT OTHER"
    string browser "varchar(50) nullable"
    string os "varchar(50) nullable"
    string referrer_domain "varchar(255) nullable"
    string visitor_hash "char(64) daily HMAC"
    boolean is_bot "default false"
  }
```

| Index | Purpose |
|---|---|
| `Link_code_key` unique on `code` | Redirect cache-miss lookup, alias uniqueness |
| `Link_owner_id_idx` on `owner_id` | Future accounts; currently useless (`owner_id` never set) |
| `Click_link_id_clicked_at_idx` on `(link_id, clicked_at)` | All analytics range queries + cascade delete |

Design choices and tradeoffs:

- **Denormalized `click_count` / `last_clicked_at`** on Link → lifetime totals without scanning Click; must be kept consistent, single-row contention for hot links.
- **Internal UUID `id`** for stable FK joins; **random 7-char public `code`** doesn't leak link volume.
- **`visitor_hash`** avoids raw IPs; daily-salted HMAC limits long-term tracking but inflates multi-day unique visitor counts.
- **`referrer_domain`** stores domain only (smaller, grouped).
- **No retention/partitioning**: Click grows forever; expired Link rows are never deleted.
- **Prisma 7 + `@prisma/adapter-pg`** (`pg` pool); generated client lives in `server/src/generated/prisma` and is committed to git.

## 3.6 Docker and environment

Current `docker-compose.yml` (the whole file):

```yaml
services:
  redis:
    image: redis:7-alpine
    ports:
      - "6379:6379"
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 5s
      timeout: 3s
      retries: 5
```

Reality vs README:

- Only **Redis** is containerized. There is no `postgres` service, so `docker compose up -d postgres redis` from the README fails.
- Redis port is published to all host interfaces with no password.
- No named volume → recreating Redis loses buffered clicks and cache.
- No `server`/`client` Dockerfiles, no full-stack compose (despite README).
- Healthcheck only tests Redis liveness; nothing depends on it.

Dev workflow actually supported:
- `server`: host `npm run dev` (`tsx watch src/server.ts`), `server/.env` with `DATABASE_URL`/`REDIS_URL` pointing to `localhost`.
- `client`: host `npm run dev` (Vite `:5173`, proxies `/api` → `:4000`).
- Redis: Docker `:6379`; PostgreSQL: external/local `:5432`.

Recommended production topology (not built yet):
- Nginx serves built React files and proxies `/api/*` to Node → relative client fetch works on one origin.
- `server/Dockerfile` builds TS to JS and runs `node dist/server.js`; Postgres `postgres:16-alpine` with named volume; Redis internal only with password and AOF; worker as separate process/service.

Environment variables:

| Variable | Used by | Notes |
|---|---|---|
| `PORT` | `config/env.ts` → `server.ts` | default 3000; `.env.example` uses 4000 (Vite proxy expects 4000) |
| `DATABASE_URL` | `env.ts`, `config/prisma.ts`, `prisma7.config.ts` | PostgreSQL connection string |
| `REDIS_URL` | `env.ts`, `config/redis.ts` | Redis connection string |
| `BASE_URL` | `env.ts` → short URL builder; `app.ts` CORS in production | public base URL of short links |
| `CLIENT_ORIGIN` | `env.ts` only | validated but **never used**; CORS mistakenly uses `BASE_URL` |
| `CACHE_TTL_SECONDS` | `cache/service.ts` | default 3600 |
| `CACHE_ENABLED` | `cache/service.ts` | `"true"` / `"false"` |
| `VISITOR_HASH_SECRET` | `clicks/service.ts` | min 32 chars; daily HMAC key |
| `NODE_ENV` | `app.ts` directly | not validated in `env.ts`; switches CORS |
| `VITE_API_URL` | README only | not read by client code |

## 3.7 Runtime topology (as currently built)

```mermaid
flowchart TB
  subgraph Host["Developer machine / single server"]
    subgraph Browser
      B1["Owner browser :5173<br/>Vite dev server"]
      B2["Visitor browser"]
    end

    subgraph Node["Node process :4000"]
      API["Express app"]
      WK["Click worker<br/>setInterval 3s"]
    end

    subgraph Docker["Docker Compose (current)"]
      R[("Redis 7 Alpine<br/>:6379 published<br/>cache + clicks:buffer")]
    end

    PGHost[("Local PostgreSQL :5432<br/>(not in compose)")]
  end

  B1 -->|"SPA + /api/* proxy"| Node
  B2 -->|"GET /:code"| API
  API -->|"cache + click buffer"| R
  API -->|"links, clicks, stats"| PGHost
  WK -->|"LPOP / flush"| R
  WK -->|"batch insert + counters"| PGHost
```

## 3.8 AI prompts — system diagrams

### A. Full system architecture prompt

```text
Generate a presentation-ready system architecture diagram in Mermaid flowchart LR for a URL shortener with analytics.

Components:
1. Link owner browser running a React 19 + Vite + TypeScript SPA (Home page creates links;
   Stats page is token-gated, token sits in URL fragment and is sent as Authorization: Bearer header).
2. Visitor browser requesting short links GET /:code.
3. Node.js + Express 5 + TypeScript API in one process containing:
   HTTP layer (helmet, CORS, JSON, routes), cache-aside Redis service, redirect hot path,
   click enrichment service (UAParser, isbot, geoip-lite, daily HMAC visitor hash),
   in-process click worker flushing every 3s, stats service running 7 parallel SQL queries.
4. Redis 7: cache key link:{code} JSON with TTL capped by expiry; negative key link:{code}:missing
   defined but unused; list clicks:buffer capped at 100k via RPUSH + LTRIM, consumed by worker LPOP 500.
5. PostgreSQL: Link(id, code unique, long_url, is_active, expires_at, click_count, last_clicked_at,
   manage_token_hash) and Click(id, link_id FK cascade, clicked_at, country, device_type, browser, os,
   referrer_domain, visitor_hash, is_bot) with index Click(link_id, clicked_at).

Label edges:
- Browser -> API: POST /api/v1/links; GET /api/links/:code/stats?days=N (Authorization Bearer)
- Visitor -> API: GET /:code
- API cache -> Redis: MGET link:{code} + link:{code}:missing, SET EX; fallback to Postgres on miss/error
- API -> Visitor: 302 Location longUrl (Cache-Control no-store)
- API (dashed, after response) -> Redis: MULTI RPUSH clicks:buffer + LTRIM
- Redis -> Worker: LPOP 500 every 3s
- Worker -> Postgres: transaction createMany Click + increment Link counters
- API stats -> Postgres: 7 parallel SQL analytics queries

Group into subgraphs: Users, Frontend, Backend, Data. Use cylinder shapes for Redis and PostgreSQL,
rounded rectangles for browser components. Add a title. Output Mermaid code only.
```

### B. Database + Redis ER / data model prompt

```text
Create a Mermaid erDiagram for the data layer of a URL shortener.

PostgreSQL tables:
- Link: id uuid PK, code varchar(32) unique (public short code/custom alias), long_url text,
  is_custom_alias boolean, is_active boolean, expires_at timestamptz nullable,
  click_count int default 0 (denormalized non-bot click count), last_clicked_at timestamptz nullable,
  manage_token_hash char(64) (SHA-256 of management token), owner_id int nullable unused,
  created_at timestamptz, updated_at timestamptz.
- Click: id uuid PK, link_id uuid FK to Link.id ON DELETE CASCADE, clicked_at timestamptz,
  country char(2) nullable, device_type enum (DESKTOP, MOBILE, TABLET, BOT, OTHER),
  browser varchar(50) nullable, os varchar(50) nullable, referrer_domain varchar(255) nullable,
  visitor_hash char(64) (daily HMAC of IP + UA), is_bot boolean.
Relationship: Link ||--o{ Click : has.
Indexes to annotate in notes or labels: unique Link.code, composite Click(link_id, clicked_at).

Also show a small companion box for Redis (not a relational entity) listing keys:
link:{code} = JSON {linkId, longUrl, expiresAt} TTL min(CACHE_TTL_SECONDS, expiry);
link:{code}:missing = "1" TTL 60s (unused);
clicks:buffer = Redis list of JSON click events, capped at newest 100,000.

Use clean attribute types and concise labels. Output valid Mermaid only.
```

### C. Deployment topology prompt

```text
Create a Mermaid deployment topology diagram comparing current development setup and recommended production target
for a URL shortener (React/Vite client, Express API, in-process click worker, PostgreSQL, Redis).

Current (subgraph "Development"):
- Owner browser loads Vite dev server at localhost:5173.
- Vite proxies /api requests to Express API at localhost:4000.
- Express API and click worker (setInterval 3s) run together in one Node process on host.
- redis:7-alpine container from docker-compose publishes 6379:6379, no password, no volume, healthcheck redis-cli ping.
- PostgreSQL runs locally on 5432, NOT in docker-compose.
- Missing: server Dockerfile, client Dockerfile, postgres compose service, volumes.

Recommended production (subgraph "Production target"):
- Nginx reverse proxy serves built static React files and proxies /api/* to the server container.
- server container (Node, built JS) talking to postgres and redis by Docker service name on a private network.
- postgres:16-alpine with named volume, credentials from env, healthcheck.
- redis:7-alpine internal only (no host port), password enabled, AOF persistence, volume.
- Click worker as a separate container/process consuming clicks:buffer.

Show arrows with protocols/ports and note the key differences as annotations. Output valid Mermaid flowchart only.
```

---

# Part 4 — Security & Performance Review

Everything below was found by reading the actual code in this repository. Severity: **Critical / High / Medium / Low**.

## 4.1 Security issue summary

| ID | Issue | Severity | Where |
|---|---|---|---|
| SEC-1 | Rate limiting is implemented but **never applied** (no limits on create, redirect, stats, token attempts) | High | `server/src/common/rateLimite.ts`, `routes/*`, `app.ts` |
| SEC-2 | CORS misconfigured (production uses `BASE_URL` instead of `CLIENT_ORIGIN`; dev is `*` + credentials) | Medium | `server/src/app.ts:12-17` |
| SEC-3 | No delete/revoke endpoint; cache invalidation (`invalidate`) never called; leaked tokens/malicious links can't be removed | Medium | `modules/cache/service.ts:59`, README vs routes |
| SEC-4 | Negative caching (`setMissing`) never called → random-code scans always hit PostgreSQL | Medium | `modules/redirect/service.ts:22-25`, `cache/service.ts:50` |
| SEC-5 | Error handling: Zod/invalid-JSON errors return 500 instead of 400; wrong statuses (alias → 404, expired → 400); error internals logged | Medium | `middleware/error.middleware.ts`, `links/service.ts` |
| SEC-6 | `trust proxy` not configured → wrong `req.ip` behind a reverse proxy (wrong GeoIP, visitor-hash collisions, future rate-limit bypass) | Medium | `server/src/app.ts` |
| SEC-7 | Open shortener abuse: no destination URL safety/blocklist, credentials URLs accepted, unlimited creation (phishing/malware distribution) | High | `modules/links/schema.ts`, `links/service.ts` |
| SEC-8 | Token lifecycle: no rotation/revocation; token stored in plaintext in downloaded PDF; token can't be recovered | Medium | `modules/links/service.ts`, `client/src/lib/stats-pdf.ts` |
| SEC-9 | Repo/secrets hygiene: root `.gitignore` only ignores one file; generated Prisma client + AI skill dirs committed; wrong ignore path | Medium | `.gitignore`, `server/.gitignore`, git tracking |
| SEC-10 | Docker Redis exposed on all interfaces without password, no volume; Postgres not in compose | Medium | `docker-compose.yml` |
| SEC-11 | Missing minor HTTP hardening (explicit body size, `x-powered-by`, HTTPS/HSTS at proxy) | Low | `app.ts` |
| SEC-12 | Auth semantics: missing token → 400; link existence (404) vs wrong token (403) lets any dummy-token caller distinguish existing codes; `days` validation 500 | Low | `modules/links/authorize.ts` |
| SEC-13 | Raw SQL column interpolation pattern (`Prisma.raw`) is safe now but fragile against future edits | Low | `modules/stats/repository.ts:27` |

### What the code already does well
- Management token is 256-bit random, stored only as SHA-256 hash, compared with `timingSafeEqual`.
- Token is kept in the URL fragment (not sent to servers/logs) and sent via `Authorization` header; `Cache-Control: no-store` on sensitive responses.
- Redirect is `302`, not permanently cached `301`.
- Only `http`/`https` URLs accepted, max 2048 chars, Zod validation on server (strips unknown fields), client validation for UX.
- `helmet()` enabled; raw SQL uses a fixed TypeScript union for column names and parameterized values for `linkId`/`since`/`limit`.
- IP never stored raw; only daily-salted HMAC; referrer reduced to domain.
- React escapes all rendered content; external links use `rel="noreferrer"`; no `dangerouslySetInnerHTML`.
- Cache/Redis failures fail open without leaking stack traces; unexpected errors return a generic 500 message.
- `.env` is gitignored inside `server/` and not tracked.

## 4.2 Detailed fixes — Security

### SEC-1 — Wire rate limiting (High)

**Problem:** `common/rateLimite.ts` exists and `express-rate-limit` + `rate-limit-redis` are installed, but no route imports the limiter. Anyone can create unlimited links (DB spam), hammer `GET /:code` (CPU: UA parsing, GeoIP, Redis, DB on misses), or flood the stats token gate. README claims Redis-backed rate limiting — it is not implemented. The factory also uses the default in-memory store (per-process, not shared across instances).

**Impact:** DoS, storage exhaustion, phishing abuse, inflated Redis buffer/DB click writes.

**Fix:**
1. Create Redis-backed limiters and mount them per route.
2. Set `trust proxy` correctly (SEC-6) so `req.ip` is real.
3. Use sensible limits, e.g. create `10 / 10 min / IP`, redirect `300 / min / IP`, stats `60 / min / IP`.
4. Add a global fallback limiter for unknown routes; keep error shape `{ error: { message } }`.
5. If Redis is down, avoid blocking all traffic — catch store errors or fall back to memory store (note in logs).

```ts
// server/src/common/rateLimit.ts
import rateLimit from "express-rate-limit";
import { RedisStore } from "rate-limit-redis";
import { redis } from "../config/redis.js";

const store = () =>
  new RedisStore({
    sendCommand: (...args: string[]) => redis.call(...(args as [string, ...string[]])) as Promise<any>,
    prefix: "rl:",
  });

export const createLinkLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  store: store(),
  message: { error: { message: "Too many links created. Try again later." } },
});

export const redirectLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 300,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  store: store(),
  message: { error: { message: "Too many requests." } },
});

export const statsLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 60,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  store: store(),
  message: { error: { message: "Too many requests." } },
});
```

```ts
// routes/links.route.ts
linksRouter.post("/", createLinkLimiter, validateBody(createLinkSchema), createLinks);

// routes/stats.route.ts
statsRouter.get("/:code/stats", statsLimiter, authorizeLink, getStats);

// routes/redirect.route.ts
redirectRouter.get("/:code", redirectLimiter, redirectToLink);
```

Also verify `rate-limit-redis` v6 `sendCommand` signature against installed types (ioredis `call` works). Add `app.set("trust proxy", 1)` only when actually behind one trusted proxy.

### SEC-2 — Fix CORS (Medium)

**Problem:** `server/src/app.ts:12-17`:
```ts
cors({
  origin: process.env.NODE_ENV === "production" ? process.env.BASE_URL : "*",
  credentials: true,
})
```
- Production uses `BASE_URL` (the short-link/API origin) instead of `CLIENT_ORIGIN`, so a separate frontend origin is blocked while the API origin is allowed.
- Development allows any origin with `credentials: true` (wildcard + credentials is invalid for credentialed browser requests; unnecessary since auth uses a Bearer header, not cookies).
- Reads `process.env` directly, bypassing the validated `env` object.

**Fix:** use the validated `env`, allow only explicit origins, drop `credentials` (not needed for Bearer tokens):
```ts
cors({
  origin: [env.CLIENT_ORIGIN],
  methods: ["GET", "POST", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
  credentials: false,
})
```
If SPA and API are same-origin behind Nginx, CORS can be omitted entirely or restricted to `CLIENT_ORIGIN`.

### SEC-3 — Add delete/revoke + use cache invalidation (Medium)

**Problem:** README documents `DELETE /api/links/:code` (and edit), but no route exists. `cacheService.invalidate()` is dead code. A leaked stats token or a phishing link can never be removed/deactivated; cached copies persist for up to `CACHE_TTL_SECONDS` (1 h) if the DB row is changed directly. Also `is_active` has no API to flip it.

**Fix:** add protected endpoints using the existing `authorizeLink` middleware:
```ts
// routes/links.route.ts
linksRouter.delete("/:code", authorizeLink, async (req, res) => {
  const link = res.locals.link as AuthorizedLink;
  await prisma.link.update({ where: { id: link.id }, data: { is_active: false } });
  await cacheService.invalidate(link.code);
  res.status(204).end();
});
```
- Prefer soft-delete (`is_active = false`) or hard delete (`prisma.link.delete` cascades clicks) depending on whether analytics should be kept.
- Add `POST /:code/rotate-token` (generate new token, store new hash, return it once) and call `cacheService.invalidate` whenever `code`/`is_active`/`expires_at` change.
- Future: cache cache-invalidation via pub/sub if multiple API instances must stay consistent.

### SEC-4 — Actually populate the negative cache (Medium)

**Problem:** `cacheService.setMissing(code)` is never called; `redirectService.resolve` throws 404 on DB miss without caching the miss. Random-code scanners therefore hit PostgreSQL every request. (`missing` sentinel is only ever read, never written.)

**Fix:** after the DB proves a code doesn't exist:
```ts
const link = await linksRepository.findByCode(code);
if (!link) {
  await cacheService.setMissing(code);
  throw new appError("Link not found", 404, FAIL);
}
```
Consider negative caching inactive/expired links briefly too (e.g., 30–60 s) so scanners of those codes don't hit DB. Keep TTL short so a custom alias created later becomes visible quickly (and call `invalidate` on creation if you pre-reserve names, which this code doesn't). Note: negative cache only makes sense because aliases can be created at any time — 60 s TTL is a good compromise, and `invalidate` on create prevents even that window.

### SEC-5 — Correct error handling and status codes (Medium)

**Problem:**
- `validateBody` calls `next(ZodError)`; `stats/controller.ts` calls `statsQuerySchema.parse(req.query)`; both throw `ZodError`, which is not `instanceof appError` → error middleware returns **500** "Something went wrong" for user input errors. README/comment claims 400.
- Malformed JSON body (`express.json` SyntaxError) → 500.
- Alias taken / reserved alias returns **404** (should be `409 Conflict` or `400`).
- Expired / inactive link returns **400** (README promises `410 Gone`).
- Missing token returns **400** (should be `401 Unauthorized` + `WWW-Authenticate: Bearer`).
- `error.middleware.ts` logs full error objects (fine for server logs, but never echo `err.message` for non-operational errors — current code correctly hides them).
- Client's `StatsError` treats any 400 as token failure, so future 400 validation errors will show the wrong UI.

**Fix:** map known error types explicitly:
```ts
import { ZodError } from "zod";

export default function errorMiddleware(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof appError) {
    return res.status(err.statusCode).json({ error: { message: err.message, status: err.statusText } });
  }
  if (err instanceof ZodError) {
    const message = err.issues[0]?.message ?? "Invalid input";
    return res.status(400).json({ error: { message, status: "fail" } });
  }
  const status = (err as { status?: number; type?: string })?.status;
  if ((err as Error)?.name === "SyntaxError" && status === 400) {
    return res.status(400).json({ error: { message: "Invalid JSON body", status: "fail" } });
  }
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === "P2002") return res.status(409).json({ error: { message: "Alias is already taken", status: "fail" } });
  }
  console.error(err);
  return res.status(500).json({ error: { message: "Something went wrong" } });
}
```
Also change statuses in `links/service.ts` (alias reserved/taken → `409 FAIL`), `redirect/service.ts` (expired/inactive → `410 FAIL`), and `authorize.ts` (missing token → `401 FAIL`). Update client `StatsError` to treat only `401`/`403` as token errors.

### SEC-6 — Configure `trust proxy` (Medium)

**Problem:** `req.ip` is the direct socket address. Behind Nginx/Cloudflare/load balancer, every visitor appears as the proxy IP:
- GeoIP country is wrong (proxy's country),
- `visitorHash` is identical for all visitors → unique visitor counts wrong,
- once rate limiting is added, limits would be shared/incorrect (or bypassable if proxy headers are trusted blindly).

**Fix:** add `TRUST_PROXY` to env schema and set it appropriately:
```ts
// app.ts (after creating app)
app.set("trust proxy", env.TRUST_PROXY); // e.g. 1 for one reverse proxy, false in local dev
```
For Express `req.ip` to reflect `X-Forwarded-For`, configure the proxy to overwrite/set it. Never use `trust proxy: true` on the public internet (spoofable XFF). Pair with `express-rate-limit`'s default IP key generator.

### SEC-7 — Destination URL abuse protection (High)

**Problem:** Any `http`/`https` URL is accepted with no safety check, no blocklist, no reputation service, no rate limit (SEC-1), and URLs like `http://user:pass@host` are allowed (embeds credentials in redirects). Because redirects are instant and trusted-looking, the service can be abused for phishing, malware, or spam. There's also no reporting/takedown flow. This is a product/abuse security risk, not a classic server exploit (server never fetches the URL, so no SSRF).

**Fix (layered):**
1. **Rate limit creation** (SEC-1) and require CAPTCHA/API key for burst creation.
2. Reject URLs with embedded credentials (`parsed.username || parsed.password` → 400).
3. Add an allow/deny policy: block private/loopback hostnames if not needed (`localhost`, `127.0.0.1`, `[::1]`, RFC1918 ranges via `net.isIP` + CIDR checks) — mostly to avoid internal-looking links; decide per product.
4. Integrate a URL safety feed: Google Safe Browsing / Web Risk API or URLhaus/PhishTank lookup (async on creation and/or periodic re-scan); block or flag malicious destinations.
5. Store and expose abuse reports; add admin disable (`is_active = false`) + cache invalidation (SEC-3).
6. Set `Referrer-Policy`/interstitial warning page if you want a "you are leaving" screen (optional for shorteners).
7. Log/alert on creation spikes and repeated domains from one IP/ASN.

### SEC-8 — Token lifecycle & PDF privacy (Medium)

**What is good:** 256-bit random token, SHA-256 hash storage, constant-time compare, returned once, no plaintext in DB, sent via header/fragment.

**Gaps:**
- No token rotation or revocation endpoint; if token leaks you can only delete the whole link (which doesn't exist yet — SEC-3).
- Tokens never expire and have no scope (stats only, no edit/delete currently, but future endpoints must reuse `authorizeLink`).
- `stats-pdf.ts` writes the token in plaintext into a downloadable PDF; that file on a shared computer exposes analytics (stats only, no destructive actions — moderate risk). The UI warns "keep private" in the PDF, good.
- Token in URL fragment can land in browser history/bookmarks/screenshots; shared screenshots of stats links leak access. Consider allowing the token to be entered only via gate (already supported) and making the "copy analytics link" action explicit.

**Fix:**
- Add `POST /api/v1/links/:code/token/rotate` (auth with current token) returning a new token once and replacing `manage_token_hash`.
- Add `DELETE`/deactivate (SEC-3).
- Optionally store a token `id`/prefix to allow multiple tokens or expiry later.
- Keep SHA-256 (fine for 256-bit random tokens; no need for bcrypt/argon because tokens are high-entropy, not passwords). Standardize stored hash length validation before `timingSafeEqual`.
- PDF: make including the token opt-in (checkbox) or add a strong warning; default to not embedding token.

### SEC-9 — Repository and secret hygiene (Medium)

**Problems:**
- Root `.gitignore` contains only `url-shortener-infrastructure.md` (which is tracked anyway). Root-level `.env`, `dist`, `node_modules` are not ignored (though `client/.gitignore` and `server/.gitignore` cover their own dirs).
- `server/src/generated/prisma/*` is tracked in git even though `server/.gitignore` has `/generated/prisma` (pattern points to `server/generated/prisma`, not `server/src/generated/prisma`). Generated code bloats the repo, can drift from schema, and may need regeneration.
- `server/.agents/`, `server/.claude/`, `server/.windsurf/`, `skills-lock.json` (huge AI skill docs) are committed — repo noise, not app code.
- `server/.env` exists locally (ignored, good) — never commit it; `.env.example` has safe placeholders only.
- `.env.example` was modified in working tree, `schema.prisma` modified (comments removed) — uncommitted changes, review before committing.

**Fix:**
```gitignore
# root .gitignore
node_modules/
dist/
build/
.env
.env.*
!.env.example
coverage/
*.log
url-shortener-infrastructure.md
```
In `server/.gitignore` change to:
```gitignore
node_modules
.env
src/generated/prisma/
```
Then untrack generated/tooling files:
```bash
git rm -r --cached server/src/generated/prisma
git rm -r --cached server/.agents server/.claude server/.windsurf server/skills-lock.json
```
Add `"prisma generate"` to install/build scripts. Verify with `git status` and `git ls-files | findstr .env` that no `.env` or secret is tracked (currently only `.env.example` is).

### SEC-10 — Docker/Redis exposure (Medium)

**Problems:** `docker-compose.yml` publishes Redis `6379:6379` on all interfaces with no password. Anyone on the network can read/cache-poison `link:{code}` (set arbitrary redirect targets!), push fake clicks to `clicks:buffer`, LPOP/destroy analytics data. No volume means losing clicks on container restart/recreate. Postgres isn't managed by compose at all; README commands fail.

**Fix (current compose minimum):**
```yaml
services:
  redis:
    image: redis:7-alpine
    command: ["redis-server", "--requirepass", "${REDIS_PASSWORD}", "--appendonly", "yes"]
    ports:
      - "127.0.0.1:6379:6379"   # local dev only; remove in production
    volumes:
      - redis-data:/data
    healthcheck:
      test: ["CMD-SHELL", "redis-cli -a $${REDIS_PASSWORD} ping | grep PONG"]
      interval: 5s
      timeout: 3s
      retries: 5

  postgres:
    image: postgres:16-alpine
    environment:
      POSTGRES_USER: ${POSTGRES_USER}
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD}
      POSTGRES_DB: ${POSTGRES_DB}
    ports:
      - "127.0.0.1:5432:5432"
    volumes:
      - pgdata:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U $${POSTGRES_USER} -d $${POSTGRES_DB}"]
      interval: 5s
      timeout: 3s
      retries: 5

volumes:
  redis-data:
  pgdata:
```
And set `REDIS_URL=redis://:${REDIS_PASSWORD}@localhost:6379` (or service name in containers). In production don't publish data ports at all; use a private network and TLS/auth. Note: cache data is disposable, but `clicks:buffer` is not — AOF/volume protects buffered clicks, though a proper durable queue (Streams/DB) is better (see PERF-4).

### SEC-11 — Minor HTTP hardening (Low)

- Explicit body limit: `app.use(express.json({ limit: "16kb" }))` (default 100 KB is acceptable, explicit is better).
- `app.disable("x-powered-by")` to be certain the header is gone (verify with `curl -I`).
- Terminate TLS at the reverse proxy and enable HSTS there (helmet sets HSTS header, but only useful over HTTPS; behind a proxy also ensure `X-Forwarded-Proto` handling).
- Add request timeouts (`server.requestTimeout`, `headersTimeout`) and keep-alive tuning at proxy/server.
- Remove `credentials: true` from CORS (SEC-2). No cookies are used, so CSRF risk is minimal; don't introduce cookie auth without CSRF protection.
- Validate/encode response headers: `res.redirect` with a URL validated by `new URL()` is safe against header injection.

### SEC-12 — Auth/error semantics and enumeration (Low)

**Problem:** `authorizeLink` returns `400` for missing token (should be `401`), `404` when the link doesn't exist, `403` when the token is wrong. Since redirect reveals code existence anyway (`GET /:code` → 302 vs 404), code enumeration is already public. Still, for stats requests: with any random Bearer token an attacker can distinguish existing vs non-existing codes (404 vs 403) without a valid token. Not high impact for public short links, but fix semantics and rate limit (SEC-1).

**Fix:** check token presence → `401`; compare token against hash once link is found → `403`; always rate limit stats requests; use identical response timing (hashing is constant-time; DB lookup time differs, acceptable). Return `401` and update client accordingly.

### SEC-13 — Raw SQL robustness (Low)

`statsRepository.breakdown` does `Prisma.raw(\`"${column}"\`)` where `column` is typed as a union and never comes from user input — currently safe. Keep it that way: add a runtime allowlist assertion (e.g., `const COLUMNS = ["country", ...] as const; if (!COLUMNS.includes(column)) throw ...`) and never pass request fields into `Prisma.raw`. All values use tagged-template parameterization, which Prisma sends as bind parameters.

## 4.3 Performance issue summary

| ID | Issue | Severity | Where |
|---|---|---|---|
| PERF-1 | Stats does 7 parallel queries + `COUNT(DISTINCT visitor_hash)` per request, unindexed bot filter, no caching | High at scale | `modules/stats/*` |
| PERF-2 | Redirect cache: 2-key MGET + JSON.parse every request; no negative cache (writes); no stampede protection; no in-process cache | Medium | `modules/cache/service.ts`, `redirect/service.ts` |
| PERF-3 | No rate limiting → trivial CPU/DB/Redis exhaustion; UA parsing and GeoIP run in the API process | High | `clicks/service.ts`, routes |
| PERF-4 | Click pipeline is in-process, at-least-once with duplicate/ordering caveats, 100k cap silently drops events, no idempotency, 3 s/500/20 limits | Medium | `modules/clicks/*` |
| PERF-5 | Hot-row contention on `Link.click_count` updates; per-click transaction in fallback path | Medium | `clicks/repository.ts` |
| PERF-6 | Prisma/pg pool not configured; 7 concurrent stats queries can take 7 of ~10 default pool connections; worker shares pool | Medium | `config/prisma.ts`, `stats/repository.ts` |
| PERF-7 | No query/connection timeouts, no metrics, no load test results (README has TODO placeholders) | Medium | global |
| PERF-8 | Frontend: no absolute API base for non-proxied prod, unused assets, large CSS, no compression config; lazy Stats/jsPDF/QR are good | Low | `client/*` |
| PERF-9 | Click table grows unbounded (no partitioning/retention/pre-aggregation) | High at scale | schema / DB ops |
| PERF-10 | `geoip-lite` memory footprint + sync lookup; `isbot`/UA parser CPU per click; no sampling | Low | `clicks/service.ts` |
| PERF-11 | Expired links never cleaned; `owner_id` index unused; `is_custom_alias` never read | Low | schema / jobs |

## 4.4 Detailed fixes — Performance

### PERF-1 — Analytics queries (High at scale)

**Problem:** Each stats request runs 7 raw SQL queries in parallel:
- `summary` does `COUNT(*)` and `COUNT(DISTINCT visitor_hash)` over all clicks in the range.
- `clicksByDay` and five `breakdown` queries each scan the same range again.
- All filter `is_bot = false`, but the composite index is only `(link_id, clicked_at)` — Postgres must fetch rows to filter bots and read grouping columns (`country`, `device_type`, `browser`, `os`, `referrer_domain`, `visitor_hash`) from the heap.
- No caching: every dashboard open/range toggle re-runs everything. Default UI `staleTime` is only 30 s.

**Fix (incremental):**
1. Add a **partial index** so bot filtering and heap reads are reduced (and optionally include breakdown columns):
```sql
CREATE INDEX "Click_active_analytics_idx"
  ON "Click" ("link_id", "clicked_at")
  WHERE is_bot = false;

-- or covering (larger, faster for stats):
CREATE INDEX "Click_active_covering_idx"
  ON "Click" ("link_id", "clicked_at")
  INCLUDE (country, device_type, browser, os, referrer_domain, visitor_hash)
  WHERE is_bot = false;
```
(Measure size/write cost; keep the original composite index or replace it.)
2. **Pre-aggregate** daily stats in a table like `LinkDailyStat(link_id, day, clicks, unique_visitors, ...)` updated by the click worker (upsert per batch), and query that for `days` ranges. Breakdowns can be maintained as daily counter rows or computed from Click only for short ranges.
3. **Cache stats responses in Redis** for 30–120 s keyed by `stats:{code}:{days}` (invalidate on link delete/edit; analytics can tolerate slight staleness).
4. Reduce queries: combine breakdowns with `GROUPING SETS`/`UNION ALL` into one query, or run sequentially if pool pressure is high.
5. Use `COUNT(DISTINCT visitor_hash)` only where needed; with daily-salted hashes, unique visitors over a multi-day range is inflated anyway (see Correctness C2) — decide the right metric before optimizing it.

### PERF-2 — Redirect cache efficiency (Medium)

**Problem / observations:**
- Hot path does one Redis `MGET` (two keys) + `JSON.parse` per redirect. `MGET` itself is one round trip — good. Negative caching is read but never written (SEC-4), so every unknown code hits PostgreSQL.
- `setLink` is called after DB miss without any jitter; popular links expiring together can create DB spikes (not huge with random codes, but aliases/expiry times can align).
- No cache stampede protection: if a hot link's cache entry expires, every concurrent request queries PostgreSQL.
- No in-process micro-cache: even with Redis <1 ms RTT, an LRU/TTL map in the API process can eliminate most Redis round trips for the hottest codes. Be careful with invalidation across instances (keep TTL tiny, e.g. 1–5 s, or skip).
- `CACHE_ENABLED=false` returns `miss` and never writes — fine for benchmarking.

**Fix:**
- Call `setMissing` on DB miss (SEC-4).
- Add TTL jitter: `ttl = Math.max(1, ttl - Math.floor(Math.random() * 60))` or add small random offset, so related keys don't expire simultaneously.
- Add single-flight on cache miss: use Redis lock (`SET lock:{code} 1 NX EX 5`) or an in-process `Map<string, Promise>` so only one DB query per code runs when concurrent misses occur; fall back to DB if lock fails.
- Alternatively store JSON once and encode negative value in the same key (e.g., special payload) to keep one key; current two-key MGET is already one RTT, so low priority.
- Add jittered TTL + monitor hit rate (`redis.info` or counters) to verify cache effectiveness.

### PERF-3 — Protect the process event loop (High)

**Problem:** No rate limits anywhere (SEC-1). Each click after redirect runs `new UAParser(...)`, `isbot`, `geoip.lookup` (synchronous in-memory DB), HMAC, JSON stringify + Redis push. A flood of redirects consumes CPU and saturates Redis/Postgres. The redirect endpoint also does `MGET` + possibly DB.

**Fix:** rate limit (SEC-1) at proxy and app level; add a global limiter; consider sampling click enrichment under extreme load (e.g., record lightweight event and enrich asynchronously) or moving enrichment to a worker; keep UA parsing/GeoIP off the critical path (already after response, but still on the same event loop). Use `geoip-lite`'s preloaded DB once (it is loaded lazily on first lookup) and avoid lookups for empty/private IPs. Set server timeouts and monitor event-loop lag.

### PERF-4 — Click pipeline durability, ordering, throughput (Medium)

**Problems:**
1. **Silent drops:** `LTRIM ... -100000 -1` drops the oldest events when the buffer exceeds 100k (e.g., DB outage or traffic spike). Analytics data lost with no metric.
2. **At-least-once duplicates:** if `recordBatch` transaction commits but the client gets an error (connection drop after commit), the worker requeues the raw batch → duplicate Click rows and double-incremented `click_count`.
3. **Ordering bias:** failed batches are pushed to the **tail**; new events are processed first. `recordBatch` sets `last_clicked_at = max(clickedAt in batch)` as an **absolute** value, so an older requeued batch can move `last_clicked_at` backwards. Same race exists when the Redis fallback writes a newer click directly while older events are still buffered.
4. **Throughput limits:** 500 events/batch, 20 batches/3 s per process = 10k/3 s per instance; multiple instances each run a worker, and every instance races on the same list (LPOP is atomic per call, so no duplicates from pop, but ordering/flush concurrency is uncontrolled).
5. **Redis persistence:** compose has no volume/AOF → buffer lost on crash (Part 3).
6. **Hot link counter contention:** each batch updates the same Link row; concurrent batches from multiple workers lock the row. Mitigated by per-batch aggregation, but still a bottleneck at high click rates.
7. **In-process worker** shares the event loop and connection pool with the API.

**Fix:**
- Use a **durable queue with ack**: Redis Streams (`XADD`, consumer group `XREADGROUP`, `XACK`, `XAUTOCLAIM`) or BullMQ; only acknowledge after DB commit; add a dead-letter list after N failures.
- Make writes **idempotent**: assign each click a UUID at creation, put a unique constraint on `Click.id` (already PK) and use `createMany({ skipDuplicates: true })` or `upsert`; for counter increments, store processed event IDs or dedupe via `ON CONFLICT DO NOTHING` and only increment for inserted rows (requires returning inserted rows via raw SQL or per-row logic). Simpler: derive stats from Click and treat `click_count` as approximate/rebuildable, or use a separate idempotency table.
- Fix `last_clicked_at` with atomic SQL: `SET last_clicked_at = GREATEST(COALESCE(last_clicked_at, $1), $1)` instead of absolute set.
- Run worker as a **separate process/container** (`WORKER_ENABLED` env flag; don't start interval in web instances, or use leader election if multiple workers). Tune batch size/interval based on load.
- Monitor `LLEN clicks:buffer` and export metrics; alert before 100k cap; avoid silent LTRIM by alerting at threshold and apply backpressure or spill to DB.
- Enable Redis AOF/volume for buffer durability, or better, write click events to Postgres/queue directly and keep Redis only for cache.
- If counter contention becomes severe, shard counters (e.g., per-hour buckets) or pre-aggregate.

### PERF-5 — Counter write contention (Medium)

`recordBatch` does one `UPDATE Link SET click_count = click_count + n, last_clicked_at = ...` per link per batch inside the same transaction as `createMany`. Under high throughput on one viral link, concurrent batches/instances serialize on that row. The single-click fallback (`record`) does the same per click when Redis is down — very expensive.

**Fix:** batch more aggressively, avoid per-click fallback transactions (enqueue to a local memory buffer or a DB-side queue table when Redis is down), use atomic `GREATEST` for `last_clicked_at`, and consider computing `click_count`/`last_clicked_at` asynchronously from Click (or maintain a separate counter table updated in aggregated intervals). Also remove `click_count` update from the fallback's per-click transaction if it becomes a hotspot.

### PERF-6 — Prisma / PostgreSQL connection pool (Medium)

- `PrismaPg` wraps `pg.Pool` with default `max: 10`. A single stats request runs 7 queries in parallel, consuming 7 connections momentarily; several concurrent stats requests + click worker + link creation can queue on the pool.
- No `connectionTimeoutMillis`/`idleTimeoutMillis`/`statement_timeout` configured.

**Fix:** configure the pool explicitly:
```ts
const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL!,
  max: Number(process.env.DB_POOL_MAX ?? 10),
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
});
```
Align `DB_POOL_MAX × instances` with Postgres `max_connections`, or put PgBouncer in transaction mode in front. Add `statement_timeout` for analytics queries (e.g., 5 s) so a huge range can't hold connections indefinitely. Limit concurrency of the 7 stats queries (e.g., run in two batches) if pool pressure is observed.

### PERF-7 — Observability and load testing (Medium)

README has TODO placeholders for measured performance. Add:
- Structured request logging (method, path, status, latency; **never log tokens/headers**) with pino or similar.
- Metrics: redirect cache hit ratio, DB fallback rate, buffer length, worker flush failure count, stats latency, pool usage.
- Health endpoint check Redis too (e.g., `redis.ping()` with timeout) and return 503 when dependencies are down (keep redirects fail-open separately).
- Load test with autocannon/k6: redirects with Redis on/off, click write throughput, stats queries at N links/M clicks. Measure p50/p95/p99.
- Graceful shutdown: await `new Promise(resolve => server.close(resolve))` before closing Redis/Prisma, with timeout; handle `unhandledRejection`/`uncaughtException` logging.

### PERF-8 — Frontend performance (Low)

Good already: lazy `Stats` route and dynamic `jspdf` import, React Query `staleTime` 30 s, `qrcode.react` SVG.
Improvements:
- Serve API and SPA behind one reverse proxy (relative `/api` works) or add env-configurable API base (`import.meta.env.VITE_API_URL`) — README mentions `VITE_API_URL` but code ignores it.
- Enable gzip/brotli and long-lived cache headers for hashed assets in Nginx; preconnect if API is separate origin.
- Remove unused `src/assets/*` and `public/icons.svg`; single large `App.css` is fine but component-scoped CSS or Tailwind would scale better if app grows.
- Consider `Intl` formatter reuse (already cached module-level — good). Avoid re-rendering chart on every parent state change (Recharts can be heavy with large `clicksByDay`, e.g., 365 points — acceptable).
- CDN/cache static assets; set `Cache-Control: immutable` for `/assets/*`.

### PERF-9 — Click table growth (High at scale)

`Click` grows one row per visit forever. Range queries scan `(link_id, clicked_at)` within the range — for long ranges (365 days) on viral links this becomes large; backup/vacuum/index maintenance grow.

**Fix:**
- **Partition** `Click` by month (PostgreSQL declarative partitioning on `clicked_at`), with indexes per partition; drop/archive old partitions per retention policy.
- Add **pre-aggregated daily stats** (PERF-1) and retention jobs for expired links / old raw clicks.
- Add a cleanup job for expired links (deactivate or delete after grace period), and delete inactive links' clicks if retention requires.
- For very large tables, BRIN on `clicked_at` for range scans (only if beneficial for your query mix).

### PERF-10 — GeoIP / UA cost (Low)

`geoip-lite` loads a sizable in-memory database and does sync lookups; `ua-parser-js` regex parsing and `isbot` run per click. At high volume this is CPU-heavy.
- Skip lookup for empty/private/loopback IPs and for bots if you don't need bot GeoIP.
- Cache UA parse results in a bounded LRU keyed by UA string (many users share identical UA strings → big hit rate).
- If CPU-constrained, enrich clicks in the worker (store raw UA + IP hash + referrer, parse during flush). That moves CPU off the request path but worker still needs CPU.
- Consider sampling analytics enrichment if exact counts of every dimension aren't required (keep total click counter exact).

### PERF-11 — Dead schema/features (Low)

- `Link.owner_id` + its index: unused until accounts exist — index costs write time, drop it or keep only when feature ships.
- `Link.is_custom_alias` stored but never returned/used — either expose in stats or remove.
- Expired links are never deleted — no cleanup job.

## 4.5 Correctness bugs found during review

| ID | Bug | Details | Fix |
|---|---|---|---|
| C1 | `last_clicked_at` can move backwards | `recordBatch` sets `last_clicked_at: c.last` absolute; failed batch requeued to tail → older batch processed after newer one and overwrites with older timestamp. Also Redis-outage fallback writes newer direct while older events are buffered. | Use SQL `GREATEST(COALESCE(last_clicked_at, $1), $1)` or compute `max(last, existing)` atomically. |
| C2 | Multi-day unique visitors inflated | `visitor_hash = HMAC(secret:YYYY-MM-DD, ip|ua)` changes every UTC day. `COUNT(DISTINCT visitor_hash)` over 30 days counts the same person once per day. | Either document as "unique daily visitors summed", or use a stable range/rotation strategy (e.g., monthly salt) with privacy tradeoff, or store both daily and stable hashes, or dedupe by a privacy-preserving stable key; rename metric in UI/README accordingly. |
| C3 | Duplicate click counts on retry | Worker requeues raw batch on any `recordBatch` error; if commit succeeded but response failed, replay inserts duplicates + double counter. No idempotency key. | Generate click UUID before enqueue and use DB idempotency (`ON CONFLICT DO NOTHING`, skip counter for duplicates) or Redis Streams with ack after commit + idempotent write. |
| C4 | Click loss at 100k cap | `LTRIM` silently drops oldest buffered events. | Alert on `LLEN`, use durable queue, avoid silent drops. |
| C5 | Validation errors return 500 | ZodError from `validateBody` and `statsQuerySchema.parse`, plus invalid JSON SyntaxError → error middleware 500 (SEC-5). | Map ZodError/SyntaxError to 400. |
| C6 | Wrong status codes | Alias taken/reserved → 404 (README says 409); expired/inactive → 400 (README says 410); missing token → 400 (should be 401). | Return 409 / 410 / 401 as documented; update client. |
| C7 | README/code drift | README claims GET `/api/links/:code`, DELETE `/api/links/:code`, `/api/health`, rate limiting, negative caching, batched clicks as future roadmap, Docker postgres service, full-stack compose, `.env` VITE_API_URL, 409/410. Code differs (actual health is `/api/v1/health`, stats is `/api/links/:code/stats`, batch click pipeline already enabled, etc.). | Update README to match reality or implement missing features. Documentation bugs confuse users/evaluators. |
| C8 | Inconsistent API versioning | Create uses `/api/v1/links`; stats uses `/api/links` (no v1). | Standardize `/api/v1/...` for all. |
| C9 | No production build/start for server | `package.json` has only `dev` with `tsx watch`; tsconfig has no `outDir`/`rootDir`; no `build`/`start`. | Add `build: tsc` (configure outDir `dist`), `start: node dist/server.js`, ensure generated Prisma client build step. |
| C10 | Shutdown not fully graceful | `server.close()` not awaited; in-flight requests can be cut before `redis.quit()`/`prisma.$disconnect()`; no `unhandledRejection` handler. | Await server close with timeout, then close dependencies. |
| C11 | Wording: "Download PDF" is credentials sheet | `stats-pdf.ts` creates a link/token details PDF, not analytics charts. | Rename UI label to "Download details PDF" or implement real analytics PDF. |
| C12 | `setMissing`/`invalidate`/`rateLimite`/`nanoid`/`owner_id`/`is_custom_alias` dead code | Unused logic makes README/tests misleading. | Wire them (SEC-1, SEC-3, SEC-4) or remove. |

## 4.6 Recommended fix order

### P0 — before deploying publicly
1. **SEC-1 / PERF-3:** Redis-backed rate limiting on create, redirect, stats; `trust proxy` (SEC-6).
2. **SEC-2:** Correct CORS (`env.CLIENT_ORIGIN`, no credentials).
3. **SEC-3:** Delete/deactivate + token rotate endpoints, call `cacheService.invalidate`.
4. **SEC-5 / C5 / C6:** Proper error handler (Zod/JSON/Prisma), correct 400/401/409/410 statuses.
5. **SEC-7:** Reject URLs with credentials; add destination blocklist/safety check; abuse reporting.
6. **SEC-10:** Secure Redis (bind loopback / password / no public port / volume) and add Postgres to compose with volume.
7. **SEC-9:** Root `.gitignore`, untrack generated Prisma client and AI skill folders, verify no secrets tracked.
8. **C9:** Server build/start scripts + deployment plan (Nginx serving SPA + proxying `/api`).

### P1 — soon after
9. **SEC-4:** Wire `setMissing` negative caching.
10. **C1:** Atomic `GREATEST` for `last_clicked_at`; **C3:** idempotent click writes / Redis Streams.
11. **PERF-1:** Partial/covering index for active clicks; short Redis stats cache; then pre-aggregation design.
12. **PERF-6:** Explicit pg pool config + statement timeout.
13. **C2:** Decide/fix unique-visitor definition and labeling.
14. **PERF-7:** Health checks (DB + Redis), structured logs/metrics, load test and fill README numbers.
15. **C7/C8/C11/C12:** Align README, versioning, labels, remove dead code.

### P2 — scale / maturity
16. **PERF-9:** Monthly partitioning + retention + pre-aggregated daily stats.
17. **PERF-4:** Move worker to separate process/service with durable queue and monitoring.
18. **SEC-8:** Token rotation/expiry model, optional accounts; PDF token opt-in.
19. **C10 / PERF-8:** Fully graceful shutdown, frontend API base/prod compression.
20. Tests (unit for code generator/URL validation/cache/expiry, integration for create/redirect/stats/click worker) + CI (GitHub Actions) + lint/typecheck scripts for server.

## 4.7 Quick reference — corrected production sketch

```nginx
# Nginx: serve SPA, proxy API (single origin so relative /api works)
server {
  listen 443 ssl http2;
  server_name short.example.com;

  root /var/www/client/dist;
  index index.html;
  location /assets/ { expires 1y; add_header Cache-Control "public, immutable"; }
  location / {
    try_files $uri $uri/ /index.html;   # SPA routes like /stats/:code
  }
  location /api/ {
    proxy_pass http://server:4000;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
  }
}
```

Key server env for production: `NODE_ENV=production`, `BASE_URL=https://short.example.com`, `CLIENT_ORIGIN=https://short.example.com`, `TRUST_PROXY=1`, strong `VISITOR_HASH_SECRET`, `DATABASE_URL` and password-protected `REDIS_URL` pointing at internal service names, `CACHE_ENABLED=true`.

## 4.8 AI prompt — generate security & performance review diagram (bonus)

```text
Create a threat-model and performance-hotspot diagram for a URL shortener architecture using Mermaid flowchart LR.

Draw components: Link owner SPA, Visitor browser, Express API, Redis cache (link:{code}, link:{code}:missing),
Redis click list (clicks:buffer), in-process worker, PostgreSQL (Link, Click), Docker network, reverse proxy.

Mark risks with colored/shaped labels (use classDef):
- High: missing rate limiting on POST /api/v1/links, GET /:code, stats; open redirect abuse (no destination safety);
  unbounded Click table growth; stats 7 parallel queries + COUNT DISTINCT over large ranges.
- Medium: CORS wrong origin (BASE_URL instead of CLIENT_ORIGIN) and wildcard+credentials in dev;
  no delete/revoke endpoint; invalidate() and setMissing() never called; trust proxy missing;
  Redis published on 0.0.0.0:6379 without password; Zod/invalid JSON errors return 500;
  click buffer cap 100k silently drops events; at-least-once duplicates and last_clicked_at regression;
  daily-salted visitor hash inflates multi-day unique visitors.
- Low: generated Prisma client and AI skill folders committed; x-powered-by/body limit/HSTS hardening;
  raw SQL Prisma.raw column pattern; unused owner_id index and nanoid.

For each risk add a dashed arrow from the affected component to a "Risk" node with a short label and severity.
Add a legend subgraph. Output valid Mermaid only.
```

---

*End of explain.md — generated from the actual repository code (client/, server/, prisma schema, docker-compose, README).*





