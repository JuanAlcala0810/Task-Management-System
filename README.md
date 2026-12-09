# Task Management System

A professional task management application built as a modular monolith in an npm-workspaces monorepo. Milestone 2 establishes the PostgreSQL and API persistence foundation. Authentication, business endpoints, and domain models are intentionally out of scope.

## Architecture

```text
Browser
  React + TypeScript + Vite
       │ REST / JSON
       ▼
  Express + TypeScript (/api/v1)
       │ health/readiness
       ▼
  Prisma Client 7 + PostgreSQL driver adapter
       │
  PostgreSQL 17 (Docker Compose)
```

The web app and API remain independent workspaces. `packages/contracts` provides shared Zod response schemas and inferred TypeScript types. The API uses a single reusable Prisma Client with the PostgreSQL driver adapter. The HTTP liveness check does not access the database; readiness executes `SELECT 1`.

### Database decisions

- Prisma ORM and Prisma Client are pinned to **7.10.1** and use Prisma's `prisma-client` generator, an explicit output directory, and `prisma.config.ts`.
- Prisma 7 requires a driver adapter for PostgreSQL, so the API uses `@prisma/adapter-pg`.
- The current Prisma schema intentionally has no models, tables, or migrations. There is no initial migration to create for an empty schema. Keep future changes in Prisma-generated, timestamped migration directories; use `migrate deploy` in deployment. Do not use `db push` as a migration strategy.
- Development uses `task_management`; integration tests use a separate local database whose name must end in `_test`. Integration tests run only a read-only connectivity query and never run against the development URL.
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

| Variable            | Local example                                                               | Purpose                                  |
| ------------------- | --------------------------------------------------------------------------- | ---------------------------------------- |
| `NODE_ENV`          | `development`                                                               | API runtime environment                  |
| `API_PORT`          | `3001`                                                                      | Express listening port                   |
| `WEB_ORIGIN`        | `http://localhost:5173`                                                     | Allowed web origin                       |
| `POSTGRES_DB`       | `task_management`                                                           | Development database created by Compose  |
| `POSTGRES_USER`     | `task_app`                                                                  | Local database role                      |
| `POSTGRES_PASSWORD` | `task_app_dev_password`                                                     | Local-only database password             |
| `POSTGRES_PORT`     | `5432`                                                                      | Host port bound to localhost             |
| `DATABASE_URL`      | `postgresql://task_app:…@127.0.0.1:5432/task_management?schema=public`      | Required API and Prisma CLI connection   |
| `TEST_DATABASE_URL` | `postgresql://task_app:…@127.0.0.1:5432/task_management_test?schema=public` | Separate local integration-test database |

The API validates PostgreSQL URL schemes and required variables at startup. When `NODE_ENV=test`, `TEST_DATABASE_URL` is also required and must differ from `DATABASE_URL`.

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

The integration-test command also validates that `TEST_DATABASE_URL` uses a local host, points to a database ending in `_test`, and does not identify the development database. The test itself performs no writes.

## Prisma workflow

Run these commands from the monorepo root:

```powershell
npm run prisma:validate
npm run prisma:generate
npm run prisma:migrate:status
```

There are no migrations yet because the schema has no models; migration status and deployment are meaningful once the first migration is added. After an approved milestone adds a model, create a development migration with a descriptive name:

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

The API can start while PostgreSQL is unavailable so that liveness remains useful; readiness will report the database as unavailable. The application does not open a database connection for every request. It reuses one Prisma Client and closes both the HTTP server and Prisma Client on `SIGINT` or `SIGTERM`.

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

`npm test` runs unit and API tests without connecting to PostgreSQL. `npm run test:integration` requires the Compose database and the separate test database above. Integration tests use only `TEST_DATABASE_URL`; a safety check aborts if it is missing, remote, not suffixed `_test`, or identical to the development database. The CI workflow starts an isolated PostgreSQL service and creates a separate test database.

## Troubleshooting

- **Connection refused:** run `docker compose ps` and `docker compose logs postgres`; wait for the service health check to pass before testing readiness.
- **Port 5432 is already in use:** set `POSTGRES_PORT` to an available local port in `.env`, then update the port in both `DATABASE_URL` and `TEST_DATABASE_URL` to match.
- **Missing or malformed database URL:** copy `.env.example` to `.env` and confirm both URLs use the `postgresql://` scheme. URL-encode special characters in usernames or passwords.
- **Integration database missing:** run the `docker compose exec ... createdb` command above. Verify the test URL uses `task_management_test`, not `task_management`.
- **Prisma Client not found:** run `npm run prisma:generate` from the repository root after setting up `.env`.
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
