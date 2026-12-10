# Task Management System — Portfolio Overview

Task Management System is a responsive task-planning application built as a TypeScript npm-workspaces monorepo. It demonstrates an end-to-end product architecture with a React client, an Express API, shared Zod contracts, and PostgreSQL persistence through Prisma.

## Architecture

```text
Browser ── React / TypeScript ── REST / JSON ── Express / TypeScript
                                                    │
                                             Prisma Client 7
                                                    │
                                               PostgreSQL 17
```

The web, API, and contracts are separate workspaces in one modular monolith. The API owns validation, authentication, authorization, and task business rules. In production, the API can serve the compiled web application from the same origin; the default Docker image runs as a non-root user and has a separate one-off migration target.

## Product capabilities

- Account registration, login, session restoration, and logout.
- Dashboard counts sourced from persisted, owner-scoped task data.
- Task creation, editing, deletion, status and priority updates, due-date management, search, filters, sorting, and pagination.
- Responsive navigation and accessible task dialogs.
- Shared request and response schemas between frontend and backend.

## Engineering decisions

- **A modular monolith:** workspaces remain independently testable without introducing service-to-service deployment complexity.
- **API as the source of truth:** server-side validation and authenticated ownership checks protect task operations.
- **Shared contracts:** Zod schemas and inferred TypeScript types are imported through explicit package exports rather than duplicated between clients.
- **Session security:** short-lived access tokens stay in browser memory; refresh tokens use backend-managed HttpOnly cookies; CSRF tokens are bound to the session; refresh rotation detects replay. Browser refresh coordination uses Web Locks where available, with a documented single-tab fallback.
- **Data isolation:** task queries are scoped to the authenticated owner, and frontend query caches are isolated and cleared on account changes.
- **Database changes:** PostgreSQL schema changes use committed Prisma migrations. Production startup does not synchronize or mutate the schema.
- **Initial bundle:** authenticated query code and task contracts remain outside the login route. The measured entry chunk and route transfers are documented in the root README; measurements are local Chromium byte counts, not real-world latency claims.

## Quality and verification

The repository includes strict TypeScript checks, ESLint, Prettier, unit and component tests, PostgreSQL integration tests, Playwright user journeys, axe-core accessibility scans, and a production-container build in CI. The tests use isolated PostgreSQL test data and synthetic accounts. See the [README](../README.md) for current command details and the [deployment guide](./deployment.md) for production operations.

The Playwright portfolio-capture test writes sanitized screenshots to the ignored local directory `.artifacts/portfolio/`. They use a reserved synthetic email domain and synthetic task content; no passwords, tokens, cookies, or personal account data are shown. These generated files are local artifacts, not source-controlled assets.

| Screenshot                                   | View                                    |
| -------------------------------------------- | --------------------------------------- |
| `.artifacts/portfolio/login.png`             | Login                                   |
| `.artifacts/portfolio/registration.png`      | Registration                            |
| `.artifacts/portfolio/dashboard-desktop.png` | Desktop dashboard with a synthetic task |
| `.artifacts/portfolio/task-create.png`       | Task creation dialog                    |
| `.artifacts/portfolio/task-edit.png`         | Task editing dialog                     |
| `.artifacts/portfolio/dashboard-mobile.png`  | Mobile dashboard                        |
| `.artifacts/portfolio/tasks-empty.png`       | Empty task list                         |

## Demonstration outline

1. Register a local account and restore a session after a page reload.
2. Create a task with a due date, change its status or priority, and edit or clear the due date.
3. Search and filter the task list, then compare dashboard counts with the persisted task state.
4. Sign out and confirm that protected routes require a fresh session.
5. Review the API, shared contracts, migrations, tests, and deployment artifacts to discuss the design trade-offs.

## Scope and limitations

This repository is not a public deployment and does not include provider-specific infrastructure. Registration is open; email verification, password recovery, and MFA are not implemented. Authentication rate limiting is in-memory and per process, so multi-instance public exposure requires a shared limiter and further abuse-control work. Monitoring, backup configuration, and provider-managed TLS are deployment responsibilities. Existing access tokens remain usable until their short expiry after logout.
