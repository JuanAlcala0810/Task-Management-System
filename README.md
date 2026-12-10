# Task Management System

A professional, responsive task management application built as a modular monolith in an npm-workspaces monorepo. The React frontend provides account access and task workflows backed by PostgreSQL, secure cookie-based refresh sessions, and owner-scoped API operations.

## Architecture

```text
Browser
  React + TypeScript + Vite
       │ REST / JSON
       ▼
  Express + TypeScript (/api/v1)
       │ auth, tasks, health/readiness
       ▼
  Prisma Client 7 + PostgreSQL driver adapter
       │
  PostgreSQL 17 (Docker Compose)
```

The web app and API remain independent workspaces. `packages/contracts` provides shared Zod request/response schemas and inferred TypeScript types. The API uses a single reusable Prisma Client with the PostgreSQL driver adapter. The HTTP liveness check does not access the database; readiness executes `SELECT 1`.

The production container serves the compiled web application and `/api` from the same Express origin. Hashed assets receive immutable caching, HTML remains revalidatable, and unknown API paths always return JSON rather than the SPA shell.

### Database decisions

- Prisma ORM and Prisma Client are pinned to **7.10.1** and use Prisma's `prisma-client` generator, an explicit output directory, and `prisma.config.ts`.
- Prisma 7 requires a driver adapter for PostgreSQL, so the API uses `@prisma/adapter-pg`.
- The Prisma schema includes `User` and `RefreshToken` session models, introduced by a committed timestamped migration. Use Prisma migrations for schema changes and `migrate deploy` in deployment; do not use `db push` as a migration strategy.
- Tasks belong to one user and are deleted when that user is deleted (`ON DELETE CASCADE`). Task timestamps use PostgreSQL `TIMESTAMPTZ(3)`. Owner-scoped indexes cover common filters and sort columns.
- Task status enum order is `TODO`, `IN_PROGRESS`, `DONE`; priority enum order is `LOW`, `MEDIUM`, `HIGH`. These database enum orders define ascending/descending enum sorting.
- Development uses `task_management`; integration tests use a separate local database whose name must end in `_test`. Integration tests use only `TEST_DATABASE_URL` and create/clean up synthetic test accounts there.
- Refresh-token values are stored only as SHA-256 hashes in PostgreSQL. Token rotation is transactional, retains the original family's absolute expiry, and revokes the family if a rotated token is replayed.
- PostgreSQL data is stored in the existing named Compose volume. The host port is bound to `127.0.0.1`.

## Technology stack

| Area             | Technologies                                                                              |
| ---------------- | ----------------------------------------------------------------------------------------- |
| Frontend         | React, TypeScript, Vite, React Router, TanStack Query, Zod, React Hook Form, Tailwind CSS |
| Backend          | Node.js, Express, TypeScript, Zod                                                         |
| Persistence      | PostgreSQL 17, Prisma ORM 7, `@prisma/adapter-pg`                                         |
| Shared contracts | Zod, TypeScript                                                                           |
| UI               | Radix UI, Lucide                                                                          |
| Quality          | ESLint, Prettier, Vitest, React Testing Library, Supertest, Playwright                    |
| CI               | GitHub Actions with an isolated PostgreSQL service and production-container build         |

## Repository structure

```text
.
├── .github/
│   ├── copilot-instructions.md
│   └── workflows/ci.yml
├── apps/
│   ├── api/
│   │   ├── prisma/
│   │   │   ├── migrations/       # Timestamped Prisma migration directories
│   │   │   └── schema.prisma
│   │   ├── src/
│   │   │   ├── config/           # Startup environment validation
│   │   │   ├── database/         # Shared Prisma Client and connectivity check
│   │   │   ├── middleware/       # Centralized HTTP error handling
│   │   │   ├── modules/auth/     # Authentication and refresh-session lifecycle
│   │   │   ├── modules/tasks/    # Owner-scoped task REST API
│   │   │   ├── app.ts            # Express configuration and routes
│   │   │   └── server.ts         # Listener and graceful shutdown
│   │   ├── prisma.config.ts
│   │   └── scripts/              # Integration database safety guard
│   └── web/
│       ├── e2e/                 # Browser journeys and isolated test cleanup
│       └── src/
│           ├── app/             # Router and authenticated workspace shell
│           ├── components/ui/   # Shared accessible UI primitives
│           ├── features/auth/   # Browser session and authentication forms
│           ├── features/tasks/  # Dashboard, task workflows, and API queries
│           └── lib/             # API transport and query-client configuration
├── packages/
│   └── contracts/src/            # Shared auth, task, and health schemas/types
├── docs/                          # Deployment and portfolio documentation
├── .env.example
├── .dockerignore
├── Dockerfile
├── compose.yaml
├── playwright.config.ts
└── package.json
```

## Prerequisites

- Node.js 22.12 or newer and npm 10 or newer.
- Docker Desktop for Windows with the WSL2 backend enabled and running.

## Installation and environment

From the repository root, install the locked workspace dependencies:

```powershell
npm ci
Copy-Item .env.example .env
```

The example file uses safe local-only credentials. `.env` and other environment files are ignored by Git. The API and Prisma CLI load `.env` relative to the monorepo root even when commands run from `apps/api`.

| Variable                    | Local example                                                               | Purpose                                                |
| --------------------------- | --------------------------------------------------------------------------- | ------------------------------------------------------ |
| `NODE_ENV`                  | `development`                                                               | API runtime environment                                |
| `PORT`                      | Provider-assigned; takes precedence when set                                | Host-injected Express listening port                   |
| `API_PORT`                  | `3001`                                                                      | Local fallback listening port                          |
| `WEB_ORIGIN`                | `http://localhost:5173`                                                     | Allowed web origin                                     |
| `POSTGRES_DB`               | `task_management`                                                           | Development database created by Compose                |
| `POSTGRES_USER`             | `task_app`                                                                  | Local database role                                    |
| `POSTGRES_PASSWORD`         | `task_app_dev_password`                                                     | Local-only database password                           |
| `POSTGRES_PORT`             | `5432`                                                                      | Host port bound to localhost                           |
| `DATABASE_URL`              | `postgresql://task_app:…@127.0.0.1:5432/task_management?schema=public`      | Required API and Prisma CLI connection                 |
| `TEST_DATABASE_URL`         | `postgresql://task_app:…@127.0.0.1:5432/task_management_test?schema=public` | Separate local integration-test database               |
| `ACCESS_TOKEN_SECRET`       | Generated base64url secret, at least 43 characters                          | Signs short-lived access JWTs                          |
| `CSRF_SECRET`               | Different generated base64url secret, at least 43 characters                | Signs double-submit CSRF tokens                        |
| `ACCESS_TOKEN_TTL_SECONDS`  | `900`                                                                       | Access-token lifetime                                  |
| `REFRESH_TOKEN_TTL_SECONDS` | `604800`                                                                    | Absolute refresh-session lifetime                      |
| `AUTH_TOKEN_ISSUER`         | `task-management-api`                                                       | Required JWT issuer                                    |
| `AUTH_TOKEN_AUDIENCE`       | `task-management-web`                                                       | Required JWT audience                                  |
| `AUTH_RATE_LIMIT_WINDOW_MS` | `900000`                                                                    | Registration/login rate-limit window                   |
| `AUTH_RATE_LIMIT_MAX`       | `10`                                                                        | Registration/login attempts per window and process     |
| `TRUST_PROXY_HOPS`          | `0`                                                                         | Explicit trusted reverse-proxy hop count               |
| `VITE_API_BASE_URL`         | `/api/v1`                                                                   | Browser API base path; local Vite proxies to port 3001 |

The API validates PostgreSQL URLs, authentication secrets, and required variables at startup. Generate separate secrets before starting the API; for example, use `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"` twice and place the outputs in the ignored `.env` file. Production requires at least 32-byte base64url-formatted secrets and rejects placeholders and low-diversity values. Generate them with a cryptographically secure random source; never reuse development values in production. When `NODE_ENV=test`, `TEST_DATABASE_URL` is also required and must differ from `DATABASE_URL`.

## PostgreSQL

Review the resolved Compose configuration, start PostgreSQL, and check its health:

```powershell
docker compose config
docker compose up -d
docker compose ps
docker compose logs postgres
```

The service uses the existing `postgres:17-alpine` image and `postgres_data` named volume. The published port is available only on `127.0.0.1`. Stop the service without deleting its data:

```powershell
docker compose stop
```

Do not use `docker compose down -v`; it deletes the persistent database volume.

Create the isolated database once before running integration tests:

```powershell
docker compose exec postgres createdb -U task_app task_management_test
```

The integration-test command also validates that `TEST_DATABASE_URL` uses a local host, points to a database ending in `_test`, and does not identify the development database.

## Prisma workflow

Run these commands from the monorepo root:

```powershell
npm run prisma:validate
npm run prisma:generate
npm run prisma:migrate:status
```

The committed authentication and task migrations should be applied to a newly provisioned database with:

```powershell
npm run prisma:migrate:deploy
```

For future schema changes, create a development migration with a descriptive name:

```powershell
npm run prisma:migrate:dev --workspace=@task-management/api -- --name add_domain_model
```

Deploy committed migrations with:

```powershell
npm run prisma:migrate:deploy
```

Do not use `prisma db push` in place of migrations. Generated Prisma Client sources are written under `apps/api/src/generated/prisma`; they are regenerated by API development, type-check, build, and test scripts and are ignored by Git.

## Running the API

Start PostgreSQL first, then run the API from the monorepo root:

```powershell
npm run dev:api
```

The API validates its secrets and database configuration at startup. The application does not open a database connection for every request. It reuses one Prisma Client and closes both the HTTP server and Prisma Client on `SIGINT` or `SIGTERM`.

## Running the web application

Start the web workspace independently:

```powershell
npm run dev:web
```

Vite serves the frontend at `http://localhost:5173` and proxies `/api` requests to `http://127.0.0.1:3001`. The default `VITE_API_BASE_URL=/api/v1` keeps browser requests same-origin. For a separately hosted API, set `VITE_API_BASE_URL` to its absolute HTTP(S) API base URL and configure the API's `WEB_ORIGIN` to the exact frontend origin.

The public landing page does not require a running API. Registration, login, and authenticated task workflows require the API, PostgreSQL, and applied Prisma migrations.

The authenticated workspace includes an overview, task list with search/filters/sort/pagination, task detail, and create/edit/delete workflows. Task data is cached per authenticated user and cleared on logout or account changes.

## Production container

The root `Dockerfile` builds the frontend, API, and shared contracts in a multi-stage Node 24 image. The runtime stage contains production dependencies only, runs as the unprivileged `node` user, and includes a liveness health check. `.dockerignore` excludes environment files, dependencies, generated Prisma Client source, local reports, and build outputs from the build context. The build uses a non-routable placeholder database URL only to generate Prisma Client; no database connection or secret is used during image construction.

Build the application image and the separate one-off migration image:

```powershell
docker build -t task-management-system:local .
docker build --target migrate -t task-management-migrate:local .
```

Provide production environment values through the hosting platform's secret/environment manager, not through the image or source control. Required values include `DATABASE_URL`, an exact HTTPS `WEB_ORIGIN`, and distinct randomly generated `ACCESS_TOKEN_SECRET` and `CSRF_SECRET` values. `PORT` is honored when assigned by the host; otherwise `API_PORT` defaults to `3001`. Set `TRUST_PROXY_HOPS` only to match the trusted TLS-terminating proxy topology. Terminate HTTPS at the platform or trusted reverse proxy; production startup rejects non-HTTPS web origins.

Apply committed migrations as a one-off release step before starting the new application version. The migration job needs only the target production `DATABASE_URL`; it does not need the application's token-signing secrets:

```powershell
docker run --rm --env-file .env.migrate task-management-migrate:local
```

The untracked `.env.migrate` file should contain only `DATABASE_URL`; never paste credentials into shell history or commit the file. The migration image applies only committed migrations with `prisma migrate deploy`; application startup does not mutate the database schema.

To run the application image locally, use a `DATABASE_URL` that is reachable from inside the container (container `localhost` is not the host machine):

```powershell
docker run --rm --name task-management-system `
  -p 127.0.0.1:3001:3001 `
  --env-file .env.production `
  -e PORT=3001 `
  task-management-system:local
```

The container serves deep links such as `/login` and `/app/tasks` from the SPA, returns JSON 404 responses for unknown `/api` paths, and does not return the SPA document for missing assets. Production deployment, TLS configuration, and provider-specific operations remain the operator's responsibility.

See the provider-neutral [deployment guide](./docs/deployment.md) for release sequencing, health probes, proxy configuration, and operational limitations. The [portfolio overview](./docs/portfolio.md) summarizes the architecture, product scope, verification, and local synthetic screenshots.

## Frontend bundle performance

The web build sets `NODE_ENV=production` in its own build process before loading Vite. The root `.env` uses `NODE_ENV=development` for the API; without this build-time override, React's development renderer and JSX runtime were included in the production bundle. The Vite development server is unchanged.

The initial measurement used commit `cd359fed6280b3d576545f206425df65ec0e2de4` in an isolated worktree. Both builds used production mode and the same locked dependencies. Browser sizes were collected from Chromium resource timing against gzip-served production assets (`encodedBodySize` is compressed response-body bytes; `decodedBodySize` is uncompressed bytes). The dashboard measurement used a restored session and one synthetic task. These are local byte measurements, not timing or real-world performance claims.

| Measurement                        |                                           Baseline |                                          Optimized |                        Change |
| ---------------------------------- | -------------------------------------------------: | -------------------------------------------------: | ----------------------------: |
| Largest entry JavaScript           |                     443,908 B raw / 135,672 B gzip |                     416,495 B raw / 127,877 B gzip |        -6.2% raw / -5.7% gzip |
| All JavaScript chunks              |                     598,859 B raw / 186,923 B gzip |                     599,184 B raw / 188,031 B gzip |        +0.1% raw / +0.6% gzip |
| Login route JavaScript             |  6 requests; 493,631 B decoded / 153,244 B encoded |  6 requests; 466,218 B decoded / 145,438 B encoded | -5.6% decoded / -5.1% encoded |
| Authenticated dashboard JavaScript | 11 requests; 572,590 B decoded / 177,409 B encoded | 13 requests; 572,915 B decoded / 178,509 B encoded | +0.1% decoded / +0.6% encoded |
| CSS output                         |                        34,334 B raw / 8,602 B gzip |                        34,334 B raw / 8,602 B gzip |                     unchanged |

The login route sends the same six JavaScript assets in both builds, but no longer needs the query provider/client or task-only contract schemas. The authenticated layout now owns the existing query provider, and auth code loads the existing query-client singleton only when it needs to clear the task cache. Tree-shakeable `./auth` and `./task` contract exports avoid pulling unrelated schemas through the shared root barrel; the schemas themselves remain shared and unchanged. Existing route-level lazy loading is preserved.

The entry chunk is now below Vite's 500 kB warning threshold without changing that threshold. The earlier 660.44 kB local build was not a valid production baseline: it included React development-only code because the API's development `NODE_ENV` leaked into the frontend build. Total emitted JavaScript is slightly larger across two extra chunks, and dashboard transfer is effectively unchanged with two additional requests. Further chunk tuning is deferred unless production measurements justify it.

## Health endpoints

Liveness is independent of PostgreSQL:

```powershell
Invoke-RestMethod http://localhost:3001/api/v1/health
```

```json
{
  "status": "ok"
}
```

## Authentication API

The API provides registration, login, access-token verification, refresh-token rotation, logout, and CSRF-token issuance. The browser frontend uses these endpoints through the following session model:

| Method | Endpoint                | Purpose                                                              |
| ------ | ----------------------- | -------------------------------------------------------------------- |
| `GET`  | `/api/v1/auth/csrf`     | Issue a signed CSRF token and readable CSRF cookie                   |
| `POST` | `/api/v1/auth/register` | Create an account and start a session (`201`)                        |
| `POST` | `/api/v1/auth/login`    | Verify credentials and start a session (`200`)                       |
| `GET`  | `/api/v1/auth/me`       | Return the authenticated public user; requires a Bearer access token |
| `POST` | `/api/v1/auth/refresh`  | Rotate the HttpOnly refresh cookie and return a new access token     |
| `POST` | `/api/v1/auth/logout`   | Revoke the refresh-token family and clear the cookie (`204`)         |

Before registration, login, refresh, or logout, the browser requests `/csrf` with `credentials: "include"` and sends the returned token in `X-CSRF-Token`; the browser supplies the matching `Origin`. The access token stays in memory and is sent as `Authorization: Bearer <token>` for `/me` and task requests. The browser never reads or stores the refresh token: it is held in an HttpOnly cookie. The readable CSRF cookie is not treated as a credential; its signed token is returned in JSON and is bound to the refresh-cookie hash when a session exists. Refresh rotates both tokens, and a page reload obtains a fresh CSRF token before attempting session restoration.

For cross-tab session restoration, browsers with Web Locks serialize refresh and use BroadcastChannel to share transient access-token updates and logout notifications. Refresh tokens are never broadcast. Browsers without Web Locks fall back to per-tab single-flight coordination; simultaneous refreshes across tabs can race. The API's replay protection may revoke that refresh-token family, in which case affected tabs must sign in again.

## Task Management API

Task endpoints require `Authorization: Bearer <access-token>`. They do not authenticate from refresh cookies and do not require CSRF tokens: authorization uses an explicitly supplied Bearer token rather than ambient browser cookies. Task responses and errors include `Cache-Control: no-store`.

| Method   | Endpoint            | Purpose                                     |
| -------- | ------------------- | ------------------------------------------- |
| `POST`   | `/api/v1/tasks`     | Create an owned task (`201`)                |
| `GET`    | `/api/v1/tasks`     | List/search/filter/sort owned tasks (`200`) |
| `GET`    | `/api/v1/tasks/:id` | Retrieve an owned task (`200`)              |
| `PATCH`  | `/api/v1/tasks/:id` | Partially update an owned task (`200`)      |
| `DELETE` | `/api/v1/tasks/:id` | Delete an owned task (`204`)                |

The API derives ownership only from the verified access-token subject. List queries, counts, reads, updates, and deletes all include the authenticated owner in their database condition. A missing task and another user's task both return the same `404` response.

### Task data and validation

- `title` is required on creation, trimmed, non-empty, and at most 120 characters.
- `description` is optional or `null`, at most 2,000 characters.
- `status` is `TODO`, `IN_PROGRESS`, or `DONE`; it defaults to `TODO`.
- `priority` is `LOW`, `MEDIUM`, or `HIGH`; it defaults to `MEDIUM`.
- `dueDate` is optional or `null` and must be an ISO 8601 datetime with a timezone. Past dates are valid. Responses serialize dates in UTC ISO 8601 form.
- On PATCH, omitted fields remain unchanged; `description: null` and `dueDate: null` clear those fields. Other fields cannot be set to `null`. Empty updates and unknown fields—including `ownerId`, `createdAt`, and `updatedAt`—are rejected with `400`.
- Due-date range boundaries are inclusive (`dueFrom` uses `>=`; `dueTo` uses `<=`). Tasks without a due date are excluded when a due-date filter is applied.
- Deleting a user cascades to that user's tasks. API users cannot alter ownership.

Create a task:

```http
POST /api/v1/tasks
Authorization: Bearer <access-token>
Content-Type: application/json
```

```json
{
  "title": "Prepare release",
  "description": "Review the release checklist",
  "priority": "HIGH",
  "dueDate": "2026-12-15T17:00:00-05:00"
}
```

The response contains the public task representation (no owner or credential fields):

```json
{
  "id": "50c1c462-4422-4c73-b9f5-3ab3c9f9e3ce",
  "title": "Prepare release",
  "description": "Review the release checklist",
  "status": "TODO",
  "priority": "HIGH",
  "dueDate": "2026-12-15T22:00:00.000Z",
  "createdAt": "2026-12-09T20:00:00.000Z",
  "updatedAt": "2026-12-09T20:00:00.000Z"
}
```

List responses use `{ "items": [], "page": 1, "pageSize": 20, "totalItems": 0, "totalPages": 0 }`. Query parameters are:

| Parameter          | Meaning                                                                                                                     |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------- |
| `page`             | Positive integer, default `1`                                                                                               |
| `pageSize`         | Positive integer, default `20`, maximum `100`                                                                               |
| `search`           | Trimmed text up to 120 characters; case-insensitive match in title or description. `%`, `_`, and `\` are treated literally. |
| `status`           | Exact status enum filter                                                                                                    |
| `priority`         | Exact priority enum filter                                                                                                  |
| `dueFrom`, `dueTo` | Inclusive ISO datetime bounds; `dueFrom` cannot be after `dueTo`                                                            |
| `sortBy`           | `createdAt`, `updatedAt`, `dueDate`, `title`, `priority`, or `status`                                                       |
| `sortOrder`        | `asc` or `desc`                                                                                                             |

The default sort is `createdAt` descending. Every ordering adds `id` ascending as a deterministic tie-breaker. Null due dates sort last in either direction. Enum values sort by the order documented above. Pagination uses database-side count and bounded offset (maximum offset 100,000); filters and search are applied identically to the item and count queries.

Example:

```http
GET /api/v1/tasks?page=2&pageSize=10&search=release&status=TODO&priority=HIGH&dueFrom=2026-12-01T00%3A00%3A00Z&sortBy=dueDate&sortOrder=asc
Authorization: Bearer <access-token>
```

Migrations are managed through Prisma. To create and apply a task schema change locally, use `npm run prisma:migrate:dev --workspace=@task-management/api -- --name descriptive_change`; deploy committed migrations with `npm run prisma:migrate:deploy`. Never reset either database or use `prisma db push` in place of migrations.

Access tokens use HS256 and validate issuer, audience, subject, issued-at, and expiry claims. The default access lifetime is 15 minutes; the refresh session's absolute lifetime defaults to seven days. Passwords are hashed with Argon2id (19,456 KiB memory, two iterations, parallelism one). Registration and login share an in-memory per-process rate limit (10 requests per 15 minutes by default). Counters reset on process restart and are not shared across replicas; this is not distributed abuse prevention. Public registration is open; email verification, password recovery, and MFA are outside this portfolio scope. Before deploying multiple API instances, configure a shared rate-limit store. The integration-test process raises its own test-only limit; application defaults remain unchanged. Set `TRUST_PROXY_HOPS` only to match the trusted proxy topology. Logging out revokes refresh sessions, but already-issued access tokens remain usable until their short expiry.

Readiness performs a lightweight database query:

```powershell
Invoke-RestMethod http://localhost:3001/api/v1/health/ready
```

When PostgreSQL is reachable, it returns HTTP 200:

```json
{
  "status": "ready",
  "database": "available"
}
```

When the database is unreachable, it returns HTTP 503 with no connection details:

```json
{
  "status": "not_ready",
  "database": "unavailable"
}
```

## Tests and quality checks

```powershell
npm test
npm run test:integration
npm run test:e2e
npm run typecheck
npm run lint
npm run format:check
npm run build
```

`npm test` runs unit and API tests without connecting to PostgreSQL. `npm run test:integration` requires the Compose database and the separate test database above. Integration tests use only `TEST_DATABASE_URL`; a safety check aborts if it is missing, remote, not suffixed `_test`, or identical to the development database. PostgreSQL-backed authentication and task tests create synthetic users and tasks only in that isolated database and clean up their own fixtures. The CI workflow starts an isolated PostgreSQL service and deploys all committed migrations against its test database before integration tests.

`npm run test:e2e` is also PostgreSQL-backed. It validates that the test URL is local, ends in `_test`, and differs from the development database; deploys migrations only to `TEST_DATABASE_URL`; then starts a test-mode API and the Vite frontend and runs Chromium journeys. Install the browser once with `npx playwright install chromium` (CI installs Chromium automatically). E2E setup and teardown remove only accounts matching the reserved `m5-e2e-*@taskflow.test` synthetic-account pattern in the isolated test database. Responsive screenshots are written to the ignored `.artifacts/milestone5/` directory and uploaded by CI for visual review. The test server raises its own in-memory auth rate limit; production defaults are unchanged.

## Troubleshooting

- **Connection refused:** run `docker compose ps` and `docker compose logs postgres`; wait for the service health check to pass before testing readiness.
- **Port 5432 is already in use:** set `POSTGRES_PORT` to an available local port in `.env`, then update the port in both `DATABASE_URL` and `TEST_DATABASE_URL` to match.
- **Missing or malformed database URL:** copy `.env.example` to `.env` and confirm both URLs use the `postgresql://` scheme. URL-encode special characters in usernames or passwords.
- **Integration database missing:** run the `docker compose exec ... createdb` command above. Verify the test URL uses `task_management_test`, not `task_management`.
- **Prisma Client not found:** run `npm run prisma:generate` from the repository root after setting up `.env`.
- **API refuses to start due to auth configuration:** generate distinct `ACCESS_TOKEN_SECRET` and `CSRF_SECRET` values and set them in the ignored root `.env`; do not use the example placeholders as production secrets.
- **Repeated authentication requests return HTTP 429:** wait for the configured rate-limit window or adjust `AUTH_RATE_LIMIT_MAX` for local development. The default limiter is in-memory and per process.
- **Readiness returns HTTP 503:** check the PostgreSQL service health, host port, credentials, database name, and `DATABASE_URL`. The response intentionally does not expose internal database errors.
- **Search or deep pagination is slow:** task search currently uses case-insensitive substring matching and offset pagination. The API caps offsets at 100,000; consider PostgreSQL trigram indexes or cursor pagination if production scale and measured query plans justify them.

## Available scripts

| Command                         | Purpose                                          |
| ------------------------------- | ------------------------------------------------ |
| `npm run dev`                   | Start the frontend and API                       |
| `npm run dev:web`               | Start only the frontend                          |
| `npm run dev:api`               | Generate Prisma Client and start only the API    |
| `npm run prisma:validate`       | Validate Prisma schema and configuration         |
| `npm run prisma:generate`       | Generate Prisma Client                           |
| `npm run prisma:migrate:dev`    | Create/apply a development migration             |
| `npm run prisma:migrate:deploy` | Apply all committed migrations                   |
| `npm run prisma:migrate:status` | Check migration status                           |
| `npm test`                      | Run unit and API tests                           |
| `npm run test:integration`      | Run PostgreSQL integration tests with safeguards |
| `npm run test:e2e`              | Run isolated Playwright browser journeys         |
| `npm run typecheck`             | Type-check all workspaces                        |
| `npm run lint`                  | Run ESLint                                       |
| `npm run format:check`          | Check Prettier formatting                        |
| `npm run build`                 | Build all workspaces                             |
