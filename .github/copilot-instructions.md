
# GitHub Copilot Instructions

## Project Overview

Task Management System is a professional task management application built as a modular monolith using an npm workspaces monorepo.

The goal is to create a secure, maintainable, testable application suitable for production deployment and professional portfolio presentation.

## Architecture

Use the following structure:

- apps/web: React frontend.
- apps/api: Express backend.
- packages/contracts: Shared validation schemas and TypeScript types.
- tests/e2e: End-to-end tests.

Keep frontend and backend independently testable.

The API is the source of truth for authentication, authorization, validation and business rules.

## Technology Stack

### Frontend
- React
- TypeScript
- Vite
- React Router
- TanStack Query
- Zod
- Vitest
- React Testing Library

### Backend
- Node.js
- Express
- TypeScript
- Prisma ORM
- PostgreSQL
- Zod
- JWT authentication
- Vitest
- Supertest

### Infrastructure
- npm workspaces
- Docker Compose
- ESLint
- Prettier
- GitHub Actions

## Coding Standards

- Use TypeScript strict mode.
- Avoid using `any`.
- Prefer small, reusable and cohesive modules.
- Use descriptive variable and function names.
- Keep functions focused on a single responsibility.
- Avoid duplicated logic.
- Use async/await for asynchronous operations.
- Handle errors explicitly.
- Validate external input.
- Keep configuration separate from business logic.
- Avoid unnecessary abstractions and dependencies.

## Backend Architecture

Organize backend features by domain.

Each feature should separate:

- Routes: HTTP endpoints.
- Controllers: HTTP request and response handling.
- Services: business logic.
- Data access: database operations when needed.
- Schemas: input validation.

Do not introduce generic repository abstractions without a concrete need.

Use centralized error handling.

Use consistent JSON responses.

Version REST endpoints under `/api/v1`.

## Frontend Architecture

Organize the frontend by features.

Keep:

- Components reusable.
- API calls separate from UI components.
- Server state managed with TanStack Query.
- Navigation managed with React Router.
- Forms and external data validated.
- Loading, error and empty states implemented.

Build accessible and responsive interfaces.

## Database Rules

- Use PostgreSQL.
- Use Prisma ORM.
- Manage schema changes through migrations.
- Never use automatic production schema synchronization.
- Use database constraints for important invariants.
- Never expose sensitive database fields to clients.

## Security Rules

- Never commit secrets or credentials.
- Never store passwords in plain text.
- Hash passwords using a secure password hashing algorithm.
- Never trust user IDs supplied by the client for ownership checks.
- Validate authorization on the backend.
- Protect authentication and refresh flows against CSRF.
- Use secure cookie settings in production.
- Validate JWT issuer, audience and expiration.
- Avoid exposing stack traces or internal errors in production.

Do not implement authentication until explicitly requested in its dedicated milestone.

## Testing Rules

- Write unit tests for important business logic.
- Write integration tests for API endpoints.
- Use an isolated test database for persistence tests.
- Test error cases and validation failures.
- Add end-to-end tests for critical user flows.
- Do not claim tests passed unless they were actually executed.

## Git Rules

Use descriptive commit messages.

Examples:

- `chore: initialize monorepo`
- `feat: add task management API`
- `feat: implement user authentication`
- `test: add task service tests`
- `docs: update project documentation`

Never commit:

- `.env`
- Credentials
- Access tokens
- Database dumps
- Local dependencies
- Build artifacts

## AI Agent Rules

Before implementing a task:

1. Inspect the existing project structure.
2. Understand the current architecture.
3. Identify the files that need modification.
4. Follow existing conventions.
5. Avoid unnecessary changes.

After implementing:

1. Run relevant tests.
2. Run TypeScript checks.
3. Run linting.
4. Run production builds when applicable.
5. Fix errors introduced by the implementation.
6. Summarize changed files and executed checks.

Do not silently replace architectural decisions.

Do not install unnecessary dependencies.

Do not implement future milestones without explicit approval.

When a requirement is ambiguous, prefer the simplest maintainable solution and explain the assumption.
