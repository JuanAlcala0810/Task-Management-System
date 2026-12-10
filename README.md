# Task Management System

A professional task management application built as a modular monolith in an npm-workspaces monorepo. The API now provides a PostgreSQL-backed authentication and session foundation. Task-management features remain out of scope.

## Architecture

```text
Browser
  React + TypeScript + Vite
       │ REST / JSON
       ▼
  Express + TypeScript (/api/v1)
       │ auth, health/readiness
       ▼
  Prisma Client 7 + PostgreSQL driver adapter
       │
  PostgreSQL 17 (Docker Compose)
```

The web app and API remain independent workspaces. `packages/contracts` provides shared Zod request/response schemas and inferred TypeScript types. The API uses a single reusable Prisma Client with the PostgreSQL driver adapter. The HTTP liveness check does not access the database; readiness executes `SELECT 1`.

### Database decisions

- Prisma ORM and Prisma Client are pinned to **7.10.1** and use Prisma's `prisma-client` generator, an explicit output directory, and `prisma.config.ts`.
- Prisma 7 requires a driver adapter for PostgreSQL, so the API uses `@prisma/adapter-pg`.
- The Prisma schema includes `User` and `RefreshToken` session models, introduced by a committed timestamped migration. Use Prisma migrations for schema changes and `migrate deploy` in deployment; do not use `db push` as a migration strategy.
- Development uses `task_management`; integration tests use a separate local database whose name must end in `_test`. Integration tests use only `TEST_DATABASE_URL` and create/clean up synthetic test accounts there.
- Refresh-token values are stored only as SHA-256 hashes in PostgreSQL. Token rotation is transactional, retains the original family's absolute expiry, and revokes the family if a rotated token is replayed.
- PostgreSQL data is stored in the existing named Compose volume. The host port is bound to `127.0.0.1`.

## Technology stack

| Area             | Technologies                                               |
| ---------------- | ---------------------------------------------------------- |
| Frontend         | React, TypeScript, Vite, React Router, TanStack Query, Zod |
| Backend          | Node.js, Express, TypeScript, Zod                          |
| Persistence      | PostgreSQL 17, Prisma ORM 7, `@prisma/adapter-pg`          |
| Shared contracts | Zod, TypeScript                                            |
| Quality          | ESLint, Prettier, Vitest, React Testing Library, Supertest |
| CI               | GitHub Actions with an isolated PostgreSQL service         |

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
│   │   │   ├── app.ts            # Express configuration and routes
│   │   │   └── server.ts         # Listener and graceful shutdown
│   │   ├── prisma.config.ts
│   │   └── scripts/              # Integration database safety guard
│   └── web/
├── packages/
│   └── contracts/src/            # Shared schemas and inferred types
├── .env.example
├── compose.yaml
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

| Variable                    | Local example                                                               | Purpose                                            |
| --------------------------- | --------------------------------------------------------------------------- | -------------------------------------------------- |
| `NODE_ENV`                  | `development`                                                               | API runtime environment                            |
| `API_PORT`                  | `3001`                                                                      | Express listening port                             |
| `WEB_ORIGIN`                | `http://localhost:5173`                                                     | Allowed web origin                                 |
| `POSTGRES_DB`               | `task_management`                                                           | Development database created by Compose            |
| `POSTGRES_USER`             | `task_app`                                                                  | Local database role                                |
| `POSTGRES_PASSWORD`         | `task_app_dev_password`                                                     | Local-only database password                       |
| `POSTGRES_PORT`             | `5432`                                                                      | Host port bound to localhost                       |
| `DATABASE_URL`              | `postgresql://task_app:…@127.0.0.1:5432/task_management?schema=public`      | Required API and Prisma CLI connection             |
| `TEST_DATABASE_URL`         | `postgresql://task_app:…@127.0.0.1:5432/task_management_test?schema=public` | Separate local integration-test database           |
| `ACCESS_TOKEN_SECRET`       | Generated base64url secret, at least 43 characters                          | Signs short-lived access JWTs                      |
| `CSRF_SECRET`               | Different generated base64url secret, at least 43 characters                | Signs double-submit CSRF tokens                    |
| `ACCESS_TOKEN_TTL_SECONDS`  | `900`                                                                       | Access-token lifetime                              |
| `REFRESH_TOKEN_TTL_SECONDS` | `604800`                                                                    | Absolute refresh-session lifetime                  |
| `AUTH_TOKEN_ISSUER`         | `task-management-api`                                                       | Required JWT issuer                                |
| `AUTH_TOKEN_AUDIENCE`       | `task-management-web`                                                       | Required JWT audience                              |
| `AUTH_RATE_LIMIT_WINDOW_MS` | `900000`                                                                    | Registration/login rate-limit window               |
| `AUTH_RATE_LIMIT_MAX`       | `10`                                                                        | Registration/login attempts per window and process |
| `TRUST_PROXY_HOPS`          | `0`                                                                         | Explicit trusted reverse-proxy hop count           |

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

The initial authentication migration is already committed and should be applied to a newly provisioned database with:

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

The API provides registration, login, access-token verification, refresh-token rotation, logout, and CSRF-token issuance. There is no authentication UI in this milestone.

| Method | Endpoint                | Purpose                                                              |
| ------ | ----------------------- | -------------------------------------------------------------------- |
| `GET`  | `/api/v1/auth/csrf`     | Issue a signed CSRF token and readable CSRF cookie                   |
| `POST` | `/api/v1/auth/register` | Create an account and start a session (`201`)                        |
| `POST` | `/api/v1/auth/login`    | Verify credentials and start a session (`200`)                       |
| `GET`  | `/api/v1/auth/me`       | Return the authenticated public user; requires a Bearer access token |
| `POST` | `/api/v1/auth/refresh`  | Rotate the HttpOnly refresh cookie and return a new access token     |
| `POST` | `/api/v1/auth/logout`   | Revoke the refresh-token family and clear the cookie (`204`)         |

For browser clients, first call `/csrf` with credentials enabled and send that pre-authentication token in `X-CSRF-Token` with the matching `Origin` on registration or login; keep cookies enabled (`credentials: "include"`). Authentication responses return a short-lived access token and a new session-bound CSRF token in JSON, place the refresh token only in an HttpOnly cookie, and update the readable CSRF cookie. Use the returned CSRF token for refresh and logout. Refresh rotates both the refresh and CSRF tokens. After a page reload, call `/csrf` again with credentials enabled; when a refresh cookie exists, the issued token is bound to that session. Send the access token as `Authorization: Bearer <token>` to `/me`. Mutating endpoints require exact-origin validation and a signed double-submit token bound to the hash of the current refresh cookie where a session exists.

Access tokens use HS256 and validate issuer, audience, subject, issued-at, and expiry claims. The default access lifetime is 15 minutes; the refresh session's absolute lifetime defaults to seven days. Passwords are hashed with Argon2id (19,456 KiB memory, two iterations, parallelism one). Registration and login share an in-memory per-process rate limit (10 requests per 15 minutes by default). Counters reset on process restart and are not shared across replicas; before deploying multiple API instances, configure a shared rate-limit store. This milestone does not provide a global multi-instance limit. The integration-test process raises its own test-only limit; application defaults remain unchanged. Set `TRUST_PROXY_HOPS` only to match the trusted proxy topology. Logging out revokes refresh sessions, but already-issued access tokens remain usable until their short expiry.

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
npm run typecheck
npm run lint
npm run format:check
npm run build
```

`npm test` runs unit and API tests without connecting to PostgreSQL. `npm run test:integration` requires the Compose database and the separate test database above. Integration tests use only `TEST_DATABASE_URL`; a safety check aborts if it is missing, remote, not suffixed `_test`, or identical to the development database. The PostgreSQL-backed authentication tests write only synthetic accounts to that isolated database and clean them up after the suite. The CI workflow starts an isolated PostgreSQL service and runs the committed migrations against its test database.

## Troubleshooting

- **Connection refused:** run `docker compose ps` and `docker compose logs postgres`; wait for the service health check to pass before testing readiness.
- **Port 5432 is already in use:** set `POSTGRES_PORT` to an available local port in `.env`, then update the port in both `DATABASE_URL` and `TEST_DATABASE_URL` to match.
- **Missing or malformed database URL:** copy `.env.example` to `.env` and confirm both URLs use the `postgresql://` scheme. URL-encode special characters in usernames or passwords.
- **Integration database missing:** run the `docker compose exec ... createdb` command above. Verify the test URL uses `task_management_test`, not `task_management`.
- **Prisma Client not found:** run `npm run prisma:generate` from the repository root after setting up `.env`.
- **API refuses to start due to auth configuration:** generate distinct `ACCESS_TOKEN_SECRET` and `CSRF_SECRET` values and set them in the ignored root `.env`; do not use the example placeholders as production secrets.
- **Repeated authentication requests return HTTP 429:** wait for the configured rate-limit window or adjust `AUTH_RATE_LIMIT_MAX` for local development. The default limiter is in-memory and per process.
- **Readiness returns HTTP 503:** check the PostgreSQL service health, host port, credentials, database name, and `DATABASE_URL`. The response intentionally does not expose internal database errors.

## Available scripts

| Command                         | Purpose                                          |
| ------------------------------- | ------------------------------------------------ |
| `npm run dev`                   | Start the frontend and API                       |
| `npm run dev:web`               | Start only the frontend                          |
| `npm run dev:api`               | Generate Prisma Client and start only the API    |
| `npm run prisma:validate`       | Validate Prisma schema and configuration         |
| `npm run prisma:generate`       | Generate Prisma Client                           |
| `npm run prisma:migrate:dev`    | Create/apply a development migration             |
| `npm run prisma:migrate:deploy` | Apply committed migrations                       |
| `npm run prisma:migrate:status` | Check migration status                           |
| `npm test`                      | Run unit and API tests                           |
| `npm run test:integration`      | Run PostgreSQL integration tests with safeguards |
| `npm run typecheck`             | Type-check all workspaces                        |
| `npm run lint`                  | Run ESLint                                       |
| `npm run format:check`          | Check Prettier formatting                        |
| `npm run build`                 | Build all workspaces                             |
