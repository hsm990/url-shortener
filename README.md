# URL Shortener with Analytics

A URL shortener built with React, Node.js/Express, PostgreSQL and Redis. Short links redirect fast through a Redis cache, and every visit is recorded so the link owner can see analytics (clicks over time, countries, devices, browsers, referrers).

**Live demo:** TODO (add URL after deployment)
**Repository:** TODO

---

## Features

- Create short links from any `http`/`https` URL
- Custom aliases (optional)
- Expiry date (optional)
- QR code for every link
- Fast redirects with a Redis cache (cache-aside, negative caching)
- Click analytics: total clicks, unique visitors, clicks over time, top countries, devices, browsers, referrers
- Private stats link protected by a management token (no account needed)
- Rate limiting on link creation, backed by Redis
- Bot traffic flagged and excluded from stats
- One-command startup with Docker Compose

> Edit this list so it only contains what is actually built. Remove or move unfinished items to the Roadmap.

---

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React, Vite, TypeScript, React Router, TanStack Query, Recharts |
| Backend | Node.js, Express, TypeScript, Zod |
| Database | PostgreSQL, Prisma |
| Cache / queue | Redis (ioredis) |
| Infrastructure | Docker, Docker Compose |

---

## Architecture

```
                         +----------------------+
   Browser  ----------->  |  React app (Vite)    |   create links, view stats
                         +----------+-----------+
                                    | HTTP (JSON)
                                    v
 Visitor  -- GET /:code -->  +------------------+
                             |  Express API     |
                             +----+--------+----+
                                  |        |
                      cache       |        |  persistent data
                                  v        v
                          +---------+  +-------------+
                          |  Redis  |  | PostgreSQL  |
                          +---------+  +-------------+
```

### Redirect flow (hot path)

1. `GET /:code` arrives at the API.
2. The API looks for the code in Redis.
3. On a cache hit it uses the cached target. On a miss it queries PostgreSQL and fills the cache with a TTL.
4. The API responds with a `302` redirect.
5. The click is recorded **after** the response is sent, so the visitor never waits for analytics.

If Redis is unavailable, the API falls back to PostgreSQL and keeps working.

### Analytics access

There are no user accounts in v1. When a link is created, the API returns a management token once and stores only its SHA-256 hash. The frontend shows a **private stats link** where the token sits in the URL fragment (`#token=...`), so it is never sent to the server or written to server logs. The stats page reads the token and sends it in an `Authorization` header.

---

## Design decisions

| Decision | Reason |
|---|---|
| `302` redirect instead of `301` | A `301` is cached permanently by browsers, so repeat visits would skip the server and clicks would be undercounted |
| Cache-aside with Redis | Keeps redirects fast and the database free for writes and analytics |
| Negative caching for unknown codes | Protects the database from random-code scans |
| Cache invalidation on delete, edit and expiry | Prevents serving stale or deleted links |
| Random base62 codes with collision retry | Codes are not guessable and do not leak how many links exist |
| Separate public `code` and internal `id` | Small, fast integer joins internally; random identifier publicly |
| Denormalized `click_count` on links | Link lists do not need to count millions of click rows |
| Visitor hash instead of raw IP | `SHA-256(ip + user agent + daily secret)` gives unique-visitor counts without storing personal data |
| Referrer stored as domain only | Smaller data, better grouping, less private information |
| Composite index on `(link_id, clicked_at)` | Serves almost every analytics query |
| Management token stored as a hash | A database leak does not expose working tokens |

---

## Getting started

### Prerequisites

- Node.js (LTS)
- Docker and Docker Compose

### 1. Clone and install

```bash
git clone TODO_REPO_URL
cd url-shortener
```

### 2. Configure environment variables

Copy the example file and fill in the values:

```bash
cp .env.example server/.env
```

| Variable | Description |
|---|---|
| `PORT` | API port |
| `DATABASE_URL` | PostgreSQL connection string |
| `REDIS_URL` | Redis connection string |
| `BASE_URL` | Public base URL used to build short links |
| `CLIENT_ORIGIN` | Allowed CORS origin |
| `CACHE_TTL_SECONDS` | Cache lifetime for a link |

The client uses `VITE_API_URL`.

### 3. Run with Docker Compose (full stack)

```bash
docker compose up -d --build
```

### 4. Run in development (services in Docker, apps on your machine)

```bash
docker compose up -d postgres redis

cd server
npm install
npx prisma migrate dev
npm run dev

cd ../client
npm install
npm run dev
```

Useful commands:

| Command | Purpose |
|---|---|
| `docker compose ps` | Check service status |
| `docker compose logs -f <service>` | Follow logs |
| `docker compose down` | Stop containers (data is kept) |
| `docker compose down -v` | Stop containers and wipe volumes |
| `npx prisma studio` | Browse the database |
| `npx prisma migrate deploy` | Apply migrations in production |

---

## API

| Method | Path | Auth | Description |
|---|---|---|---|
| `POST` | `/api/links` | none (rate limited) | Create a short link |
| `GET` | `/api/links/:code` | management token | Link details |
| `GET` | `/api/links/:code/stats` | management token | Analytics for a link |
| `DELETE` | `/api/links/:code` | management token | Delete a link |
| `GET` | `/api/health` | none | Health check (database and Redis) |
| `GET` | `/:code` | none | Redirect to the original URL |

Status codes: `201` created, `302` redirect, `400` invalid input, `401`/`403` missing or wrong token, `404` unknown code, `409` alias taken, `410` expired or deactivated, `429` rate limit exceeded.

---

## Project structure

```
url-shortener/
├── client/                 # React + Vite
│   └── src/
│       ├── pages/
│       ├── components/
│       ├── api/
│       └── hooks/
├── server/                 # Express API
│   ├── prisma/             # schema and migrations
│   └── src/
│       ├── config/
│       ├── routes/
│       ├── controllers/
│       ├── services/       # business logic
│       ├── middlewares/
│       └── utils/
├── docker-compose.yml
├── .env.example
└── README.md
```

Request flow inside the API: routes → middlewares → controllers → services → Prisma / Redis. Business logic lives only in the services.

---

## Performance

Measured with TODO_TOOL (for example autocannon or k6) on TODO_MACHINE, against a database seeded with TODO_N links and TODO_M clicks.

| Scenario | Requests/sec | p95 latency |
|---|---|---|
| Redirect, Redis cache enabled | TODO | TODO |
| Redirect, Redis cache disabled | TODO | TODO |

Fill this table with real measurements only.

---

## Known limitations

- No user accounts. If the private stats link is lost, the stats for that link cannot be recovered.
- Country detection uses a local GeoIP database and can be inaccurate or empty.
- Buffered clicks in Redis can be lost if Redis crashes before they are flushed (applies only if the batched click pipeline is enabled).
- No abuse or malware scanning of destination URLs.

---

## Roadmap

- [ ] User accounts and a "My links" page
- [ ] Batched click pipeline (Redis buffer flushed to PostgreSQL by a worker)
- [ ] Pre-aggregated daily stats table
- [ ] Automated tests and a GitHub Actions workflow
- [ ] Monthly partitioning of the clicks table
- [ ] Destination URL safety checks

---

## License

MIT