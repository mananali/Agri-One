# Testing report

## Read-only audit checks

| Check | Result |
|---|---|
| Root website ESLint | Passed with no warnings after switching the admin product preview to `next/image` |
| Root TypeScript (`--noEmit --incremental false`) | Passed |
| Backend ESLint | Passed |
| Backend TypeScript (`--noEmit --incremental false`) | Passed |
| Mobile TypeScript (`--noEmit --incremental false`) | Passed |
| Prisma schema validation | Passed |
| Prisma migration status | Passed; all 27 migrations applied on the configured local database |
| Website home / Expo Web response | HTTP 200 |
| API health / readiness / Swagger | HTTP 200 |
| Public catalogue read endpoints | HTTP 200 |
| CORS from Expo Web origin | Allowed |
| Unauthenticated admin/support routes | HTTP 401 as expected |
| All Swagger write operations without credentials | 72/72 returned HTTP 401; public auth endpoints returned expected validation/authorization errors |
| CORS preflight from Expo Web origin | HTTP 204 with the requested allowed origin |
| CORS preflight from an unapproved origin | No `Access-Control-Allow-Origin` header |
| Invalid retailer registration payload | HTTP 400; DTO validation rejected it |

## Isolated integration and build checks

| Test | Result |
|---|---|
| All Swagger GET operations | 56/56 returned 2xx or expected missing-record 404 |
| Website page routes | 23/23 HTTP 200 |
| Expo Web routes | 32/32 HTTP 200 |
| API production build | Passed (`npm run build`) |
| Next production build | Passed (`npm run build`), 26 routes generated on 2026-12-09 after the final permission-editor cleanup |
| Expo Web static export | Passed, 32 routes exported |
| Supplier submission → admin approval → public catalogue → stock update | Passed on audit database |
| Admin-only endpoint from supplier token | Denied with HTTP 403 |
| Retailer registration and account session | Passed on audit database |
| Disabled account with old JWT | Initially reproduced; fixed and regression passed with HTTP 401 |
| Checkout, duplicate retry and inventory reservation | Passed; duplicate returned same order |
| Concurrent stock checkout | Passed; one of two competing requests succeeded, with no oversell |
| Cancellation | Passed; reserved stock returned to zero |
| Supplier accept → delivery → invoice → COD payment | Passed |
| Return completion and stock restoration | Passed |
| Targeted notification inbox | Passed |
| COD full/partial refund and retry idempotency | Passed; payment state and ledger rows reconciled |
| GST invoice | Passed at 18%: ₹100 taxable + ₹18 GST = ₹118; CGST/SGST ₹9 each |
| Tenant isolation | Passed; another retailer received HTTP 403 for the test order |
| Anonymous write-route authorization sweep | Passed; 72/72 write routes rejected unauthenticated requests |
| CORS origin policy | Passed; Expo Web origin allowed and an unapproved origin denied |
| Public registration DTO validation | Passed; malformed payload rejected with HTTP 400 |
| Final audit database integrity | 0 negative/over-reserved offers; 0 order total/line-total mismatches across 4 orders |

The first tenant-isolation assertion expected 404; the API correctly returned 403 Forbidden. It was recorded as a denied cross-tenant request, not an application failure.

## Not yet verified

- No automated unit/integration/E2E suite exists in the repository.
- No interactive click-through of every admin menu/form, Android device test, tablet/desktop responsive sweep, load test, security scanner, or provider sandbox test has been completed. An interactive browser session could not be started in this execution environment.
- The 72-operation sweep checked anonymous access control; it does not exercise each write endpoint's valid authenticated payload. The business flows listed above cover the tested flows only.
- No Android release AAB/APK build was attempted because EAS/release signing configuration is not present.
- All database mutation tests used the isolated local audit database. The configured `agri_one` database was not written.
- Do not infer that every API operation passed from the Swagger route count or the successful public GET checks.

## Admin portal and backup verification (2026-12-09)

| Check | Result |
|---|---|
| Authenticated admin GET endpoints used by menu pages | 27/27 returned successfully |
| Unauthenticated backup-list request | HTTP 401 |
| Download of unknown backup ID | HTTP 404 |
| Isolated backup create + authenticated download | Passed; downloaded custom-format PostgreSQL archive size matched its completed backup record |
| Backup archive validation | Passed; `pg_restore --list` recognized 39 table-data entries |
| Restore drill | Passed into a separate disposable database; 39 public tables and all 26 migrations present |
| Reports PDF export | Passed a generated PDF structural check (header, cross-reference, EOF, report sections and `.pdf` download filename); browser download was not exercised because interactive browser startup was unavailable |
| Configured `agri_one` database | Only the new rate-limit table migration was applied; rate-limit behavior checks used a disposable database |
| Expo app TypeScript | Passed (`mobile/npx tsc --noEmit --incremental false`) |
| Expo web production export | Passed; 34 routes exported on 2026-12-09 |
| Local admin web / API readiness / Expo web | HTTP 200 after starting services on ports 3000 / 3001 / 8082 |
| Production EAS config / Expo cleartext policy | `eas.json` parsed; explicit production `APP_ENV` disables Android cleartext even when the CLI environment is development |
| Login rate limit | Passed on a disposable database: invalid account login returned 401 ten times, then 429 with `Retry-After`; test login returned its disabled 404 five times, then 429 |
| Production API deployment guard | Implemented checks for a 64-hex PII key, non-example JWT/rate-limit keys, and exact HTTPS frontend origins |
| Deployment configuration | Compose and CI YAML parsed; Docker image build/Compose validation could not run because Docker is unavailable in this environment |

## Isolated integration work

Audit accounts and records remain local in `agri_one_audit_test_20261205_7a04c654`, separate from the configured `agri_one` database. The audit test database was not dropped or reset.
