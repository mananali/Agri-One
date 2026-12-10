# Production readiness

**Status: production deployment is prepared but not launched.** This repository now contains production container/TLS configuration, CI checks, persistent storage volumes, an optional off-site backup worker, production environment validation, API rate limits, and EAS Android profiles. The deployment still needs the owner's domain, server, secret values, private bucket, Expo project, and signing approval.

**Local verification update (2026-12-09):** The isolated audit flows for auth, role isolation, checkout/stock concurrency, cancellation, returns, GST invoice totals and idempotency have passed. The anonymous access sweep also passed for all 72 documented write operations. The admin backup endpoint passed a disposable database backup/download/restore drill. Login throttling passed on an isolated database: 10 invalid account attempts then HTTP 429; the development test-login route returned 404 and then 429. The configured local database has all 27 migrations applied. Production container build and TLS issuance could not be tested because Docker is not installed in this environment.

## Must complete before production

- [x] Fix active JWTs remaining usable after account disablement or role changes; the global guard now reloads current account status, role and organization.
- [x] Add persistent database-backed login/test-login rate limits; blocked attempts are logged for the admin activity/error monitor without storing raw IP, phone or login identifier.
- [x] Run isolated end-to-end tests for auth, role isolation, orders, stock concurrency, cancellation, returns, invoice totals and idempotency.
- [x] Add a production Compose template for PostgreSQL, automatic Prisma migrations, TLS reverse proxy, readiness probes and durable public/private upload volumes.
- [x] Add a scheduled off-site archive worker for the database and public/private uploads. It requires a private S3-compatible bucket, versioning, encryption, credentials and a lifecycle policy to be configured by the owner.
- [x] Reject invalid production PII keys, example JWT secrets, weak rate-limit hash keys and non-HTTPS origins at API startup.
- [x] Disable the test-retailer login in production and hide Swagger there.
- [ ] Supply production database credentials, unique secrets, domain/DNS and HTTPS URLs in the server secret store; then run the Compose deployment and verify health.
- [ ] Configure and test the owner's private S3-compatible bucket, start the `offsite-backups` profile and run a restore drill on the actual hosting setup.
- [x] Add a CI workflow for website/backend lint, TypeScript and production builds plus Expo web export.
- [x] Add container health probes, API request IDs, server-error logging and rate-limit security events.
- [ ] Connect hosting alerts to an owner-selected destination and document incident contacts.
- [ ] Obtain final legal/business review of Privacy Policy, Terms, tax invoice fields, retention rules and refund policy.

## Provider configuration

| Provider | Current state | Needed before claiming complete |
|---|---|---|
| Payment gateway | Not implemented; COD/manual records only | Provider account, server-side create/verify flow, signed webhook, idempotency and refund rules |
| OTP/SMS | Not implemented | Provider credentials, sender/template registration, expiry and abuse controls |
| Email | Not implemented | Provider credentials, verified domain, templates and delivery handling |
| Push notifications | Not implemented | Expo/APNs/FCM credentials, device token lifecycle and audience rules |
| Image/document storage | Configurable public/private paths backed by durable single-host volumes in the Compose template; optional daily archives go to a private S3-compatible bucket | Choose/provision the host and bucket, enable encryption/versioning/lifecycle, and test restore; this template does not serve live objects directly from S3 |
| Logistics/carrier | Not implemented | Carrier APIs, status reconciliation, serviceability and failure handling |
| Maps/location | Not implemented | Provider key and data/privacy rules if address geocoding is required |

## Hosting and release preparation

- Production API/web Dockerfiles, Caddy HTTPS routing, a deployment Compose file, CI workflow, and EAS APK/AAB build profiles are now present.
- The owner must provide the production host/domain/DNS, secrets, database password and private S3-compatible bucket; these values are not available in the workspace.
- Docker is not installed in this environment, so image builds, Compose validation and live TLS issuance remain to be run on the selected server.
- Connect `mobile/` to the organization's Expo account, set its `preview`/`production` public API/admin URLs in EAS environments, and approve EAS-managed Android signing before building.
- Keep deployment and production migration execution as a separately approved action.

## Production environment variable checklist

Set these in the hosting platform's secret/configuration store; do not commit live values:

| Variable | Production requirement |
|---|---|
| `NODE_ENV` | `production` |
| `PORT` | Hosting-assigned API port |
| `DATABASE_URL` | Private production PostgreSQL URL with TLS/network restrictions |
| `JWT_SECRET` | Random, unique secret of at least 32 characters |
| `JWT_EXPIRES_IN` | Explicit access-token lifetime; refresh-token flow is not implemented |
| `PII_ENCRYPTION_KEY` | Unique encryption key in the format expected by `backend/src/common/sensitive-fields.ts` |
| `FRONTEND_ORIGINS` | Exact HTTPS website/admin origins; exclude development origins |
| `NEXT_PUBLIC_API_URL` | Public HTTPS `/api/v1` endpoint used by the website |
| `EXPO_PUBLIC_API_URL` | Public HTTPS `/api/v1` endpoint compiled into the mobile app |
| `EXPO_PUBLIC_ADMIN_URL` | HTTPS admin website URL compiled into the app |
| `ENABLE_TEST_RETAILER_LOGIN` | Must not be `true` |
| `TEST_RETAILER_PHONE` / `TEST_RETAILER_EMAIL` | Omit from production unless a separately approved controlled test environment requires them |
| `DATABASE_BACKUP_DIR` / `PG_DUMP_PATH` | Private persistent backup volume and `pg_dump` path; Compose supplies these |
| `RATE_LIMIT_HASH_SECRET` | Unique random secret, at least 32 characters |
| `TRUST_PROXY_HOPS` | Set to `1` only behind the included single Caddy proxy |
| `BACKUP_S3_BUCKET`, AWS-compatible credentials, `AWS_REGION` | Required to run the optional off-site backup profile |

Payment, OTP/SMS, email, push and logistics integrations are intentionally out of scope for this completion. Maps and direct live S3 media serving also remain unconfigured.
