# Bug and risk report

**Status:** Findings and regression results from the audit/testing pass.

| ID | Severity | Finding | Evidence / root cause | Status |
|---|---|---|---|---|
| SEC-01 | High | A user whose account is disabled after login could keep using an already-issued JWT. | `backend/src/common/jwt-auth.guard.ts` originally checked only JWT signature/expiry; `/auth/me` was the only endpoint checking current account status. | **Fixed.** The global guard now reloads active status, role and organization for each protected request. Before fix `/orders` returned 200 while `/auth/me` returned 401; after fix `/orders` returned 401. |
| SEC-02 | High | Login and public test-login have no visible rate limiting or lockout control. | No throttling middleware/package or request limiting was found. Password hashing is present, but online guessing protection is not. | Confirmed by configuration/code inspection. |
| SEC-03 | High | Existing public test-retailer login creates test records when enabled. | `backend/src/modules/auth/auth.service.ts`; enabled only for development/test, and the controller documents it as disabled in production. Production env must keep the feature off. | Guard present; deployment setting still requires verification. |
| EXT-01 | Medium | OTP, payment gateway/webhook, email, push, cloud storage and logistics are not live integrations. | No provider adapters/credentials or payment webhook route were found; README documents these dependencies. | Needs external configuration and implementation. |
| TEST-01 | Medium | Automated test coverage and CI are absent. | No `*.spec.*`/`*.test.*` files, test scripts, or `.github` workflow files found. | Confirmed. |
| DEP-01 | Medium | No app/backend deployment manifests or Android release configuration are present. | No Dockerfiles, EAS build config, or hosting manifests were found; only local PostgreSQL compose service exists. | Confirmed. |
| FIN-01 | Medium | A recorded retailer refund left the associated COD payment marked `PAID`. | `backend/src/modules/admin/erp.service.ts` wrote the refund ledger row but did not reconcile payment status. | **Fixed.** Refund transactions now aggregate captured/refunded order amounts and set `PARTIALLY_REFUNDED` or `REFUNDED`. Partial/full refund, completion and idempotent retry passed on the isolated database. |

The previously modified working tree contains user/project changes. They were preserved. No production data or configured `agri_one` database records were changed; all test writes used the isolated local audit database.
