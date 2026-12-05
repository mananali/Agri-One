# Testing report

## Read-only audit checks

| Check | Result |
|---|---|
| Root website ESLint | Passed |
| Root TypeScript (`--noEmit --incremental false`) | Passed |
| Backend ESLint | Passed |
| Backend TypeScript (`--noEmit --incremental false`) | Passed |
| Mobile TypeScript (`--noEmit --incremental false`) | Passed |
| Prisma schema validation | Passed |
| Prisma migration status | Passed; 19 migrations, no pending migrations on the configured local database |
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
| Next production build | Passed (`npm run build`), 26 routes generated |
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
- No interactive click-through of every admin menu/form, Android device test, tablet/desktop responsive sweep, load test, security scanner, or provider sandbox test has been completed.
- The 72-operation sweep checked anonymous access control; it does not exercise each write endpoint's valid authenticated payload. The business flows listed above cover the tested flows only.
- No Android release AAB/APK build was attempted because EAS/release signing configuration is not present.
- All database mutation tests used the isolated local audit database. The configured `agri_one` database was not written.
- Do not infer that every API operation passed from the Swagger route count or the successful public GET checks.

## Isolated integration work

Audit accounts and records remain local in `agri_one_audit_test_20261205_7a04c654`, separate from the configured `agri_one` database. The audit test database was not dropped or reset.
