# Production readiness

**Initial assessment: Not ready for production deployment.** Local type, lint, schema and basic API checks pass, but critical security and external-service work remains. No deployment was attempted.

**Local verification update:** The isolated audit flows for auth, role isolation, checkout/stock concurrency, cancellation, returns, GST invoice totals and idempotency have passed. The anonymous access sweep also passed for all 72 documented write operations. Production requirements below are still open.

## Must complete before production

- [x] Fix active JWTs remaining usable after account disablement or role changes; the global guard now reloads current account status, role and organization.
- [ ] Add login/test-login rate limiting and abuse monitoring.
- [x] Run isolated end-to-end tests for auth, role isolation, orders, stock concurrency, cancellation, returns, invoice totals and idempotency.
- [ ] Configure and verify production PostgreSQL, migrations, backup/restore and private persistent upload storage.
- [ ] Set unique production JWT and PII encryption keys; do not reuse local development secrets.
- [ ] Set exact HTTPS frontend origins in `FRONTEND_ORIGINS` and HTTPS API base URLs in web/mobile builds.
- [ ] Ensure test login is disabled and test accounts/seeds are absent in production.
- [ ] Configure provider integrations and verify their sandbox callbacks before exposing related UI as live.
- [ ] Establish production builds, CI checks, logging, monitoring, alerting and incident response.
- [ ] Obtain final legal/business review of Privacy Policy, Terms, tax invoice fields, retention rules and refund policy.

## Provider configuration

| Provider | Current state | Needed before claiming complete |
|---|---|---|
| Payment gateway | Not implemented; COD/manual records only | Provider account, server-side create/verify flow, signed webhook, idempotency and refund rules |
| OTP/SMS | Not implemented | Provider credentials, sender/template registration, expiry and abuse controls |
| Email | Not implemented | Provider credentials, verified domain, templates and delivery handling |
| Push notifications | Not implemented | Expo/APNs/FCM credentials, device token lifecycle and audience rules |
| Image/document storage | Local `backend/uploads` and private local document directory | Durable private object storage, access controls, backup and malware/content policy |
| Logistics/carrier | Not implemented | Carrier APIs, status reconciliation, serviceability and failure handling |
| Maps/location | Not implemented | Provider key and data/privacy rules if address geocoding is required |

## Hosting and release preparation

- The repository currently has a local PostgreSQL `docker-compose.yml`; no production Dockerfiles, hosting manifests, CI workflows, or EAS Android release configuration were found.
- Select and configure separate production API, web, database, object-storage and backup services.
- Configure HTTPS, domains, reverse proxy limits, health/readiness probes, log retention, database restore drills and upload persistence.
- Prepare Android AAB/APK signing and release channel configuration; do not commit signing keys.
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
| `DATABASE_BACKUP_DIR` / `PG_DUMP_PATH` | Private persistent backup location and verified `pg_dump` binary, if local backup endpoint is used |

The mobile app has no EAS release/signing configuration yet. Payment, OTP/SMS, email, push, object storage, maps and logistics settings cannot be finalized until providers and business rules are selected.
