# Deployment Guide

This guide describes a provider-neutral production deployment for the Task Management System. It does not provision infrastructure or deploy the application.

## Deployment topology

Run the production application image as one Node.js service. Express serves both the compiled React application and `/api/v1` from the same origin. Place it behind a trusted TLS-terminating edge and connect it to a private PostgreSQL service. Do not expose PostgreSQL publicly.

The root `Dockerfile` has two targets:

- The default target builds the non-root web/API runtime image with production dependencies.
- The `migrate` target provides a one-off job that runs committed Prisma migrations.

## Required configuration

Supply configuration through the hosting platform's secret and environment-variable manager. Do not bake environment files or credentials into the image.

| Variable              | Requirement                                                                                                                                     |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `NODE_ENV`            | Set to `production`.                                                                                                                            |
| `DATABASE_URL`        | PostgreSQL connection URL reachable from the application and migration job. Prefer the provider's private network and TLS-enabled database URL. |
| `WEB_ORIGIN`          | Exact public HTTPS origin, with no path or trailing slash, for example `https://tasks.example.com`.                                             |
| `ACCESS_TOKEN_SECRET` | Unique, cryptographically random base64url value with at least 32 bytes of entropy.                                                             |
| `CSRF_SECRET`         | A different, independently generated base64url value with at least 32 bytes of entropy.                                                         |
| `PORT`                | Use the port supplied by the hosting platform. If absent, the application uses `API_PORT` (default `3001`).                                     |
| `TRUST_PROXY_HOPS`    | Set only when requests pass through a known, trusted proxy chain; match the exact number of trusted hops.                                       |

Production startup rejects HTTP origins, placeholder or weak signing secrets, and identical access-token and CSRF secrets. Never reuse development or CI credentials. `POSTGRES_*` variables configure only the local Compose database and are not used to configure the production API.

## Release procedure

1. Select an immutable source revision and build the application image from that revision:

   ```powershell
   docker build -t task-management-system:<release> .
   ```

2. Confirm CI passed for the same revision, including unit tests, PostgreSQL integration tests, Playwright, and the production-container build.
3. Ensure the target database is provisioned, privately reachable, backed up, and monitored. Verify the migration job and application have the required database access.
4. Build and run the one-off migration image with the production environment:

   ```powershell
   docker build --target migrate -t task-management-migrate:<release> .
   docker run --rm --env-file <secure-local-env-file> task-management-migrate:<release>
   ```

   The migration job needs only `DATABASE_URL`; it does not need the API's access-token or CSRF secrets. In production, inject this database credential through the platform's secret manager instead of using an environment file. Run migrations once per release, not once per application replica. The command applies committed migrations using `prisma migrate deploy`; it does not reset or synchronize the schema.

5. Deploy the application image, configure its assigned `PORT`, and route HTTPS traffic to the container. Keep the application and browser on the same origin so refresh cookies and CSRF checks retain their intended behavior.
6. Configure separate health probes:
   - Liveness: `GET /api/v1/health` (does not require PostgreSQL).
   - Readiness: `GET /api/v1/health/ready` (requires a successful database query).
7. After rollout, verify login, session restoration, task creation/edit/deletion, logout, and account isolation with synthetic accounts. Confirm that deep links load, hashed assets are cacheable, and unknown `/api` paths return JSON 404 responses.

## TLS, proxy, and session security

Terminate TLS at the hosting edge and forward traffic only to the application service. Configure `TRUST_PROXY_HOPS` to the verified proxy topology; do not enable broad trust in forwarded headers. The API validates the exact `WEB_ORIGIN`, enables credentialed CORS only for that origin, and uses `Secure`, `HttpOnly`, `SameSite=Lax` refresh cookies in production. Keep the application on HTTPS and do not weaken these settings to work around an incorrectly configured proxy.

The current auth rate limiter uses in-memory per-process counters (10 attempts per 15 minutes by default). It is not shared across restarts or replicas. Before horizontal scaling or public high-volume exposure, configure a shared rate-limit store and reassess abuse controls. Email verification, password recovery, and MFA are not implemented. Already-issued access tokens remain valid until their short expiry after logout.

## Operations and rollback

- Monitor container health, readiness failures, database connection capacity, 4xx/5xx rates, and authentication rate-limit responses. The API intentionally omits internal error details from client responses and generic error logs; add observability without logging tokens, cookies, passwords, or connection strings.
- Use the database provider's backup and point-in-time recovery capabilities. Test restoration procedures in an isolated environment; do not use database resets as routine deployment or rollback steps.
- Prefer backward-compatible, expand-and-contract schema changes for rolling deployments. Application rollback is safe only when the older code remains compatible with the applied schema. Do not automatically reverse migrations; plan a forward corrective migration or a controlled database recovery when necessary.
- Review database connection limits before increasing replicas. The current service has no distributed rate-limit backend or deployment-specific scaling configuration.

No cloud account, paid service, public endpoint, or production database is created or configured by this repository guide.
