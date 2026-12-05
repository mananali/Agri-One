# Agri-One project audit

**Audit date:** 2026-12-05 (Asia/Kolkata)
**Phase:** Audit, isolated integration tests, bug fixes and deployment preparation. Production deployment was not attempted.

## Scope and method

- Inspected the repository structure, package scripts, frontend routes, API controllers, Prisma schema and migrations, environment-variable names, authentication guards, data clients, and existing project notes.
- Ran read-only lint, typecheck, Prisma validation and migration-status checks.
- Probed the running local website, Expo web app, API health/readiness, Swagger contract, public catalogue endpoints, CORS, and unauthenticated protected endpoints.
- Did not run seed, account-creation, mutation, backup, or destructive database commands against the configured `agri_one` database.
- Created a separate local audit database, applied all migrations and seeded only that database for integration tests. All test accounts, orders, payments and inventory changes stayed there.
- Fixed two verified backend issues, then reran lint/typecheck/build and regression checks. The initial audit documentation was written before source changes.
- Found pre-existing modified and untracked files in the working tree before starting. They are preserved; see `git status` at audit start. Do not treat them as changes made by this audit.

## System inventory

| Area | Implementation | Audit evidence |
|---|---|---|
| Website/admin | Next.js 16, React 19, App Router, in repository root | 23 `page.tsx` files; 14 primary admin menus and 9 additional modules in `components/AdminControlPanel.tsx` |
| Retailer app | Expo 55, React Native 0.83, Expo Router | 34 route/screen TSX files under `mobile/app`; Expo web bundle completed and returned HTTP 200 |
| API | NestJS 11, REST, Swagger | 128 operations over 108 documented paths in Swagger; controllers under `backend/src/modules` |
| Database | PostgreSQL 17, Prisma 6 | 39 models, 22 enums, 19 migrations; configured local schema reported up to date |
| Authentication | JWT bearer tokens, bcrypt password hashes, global auth and role guards | Register/login and protected route implementations inspected; no refresh-token endpoint found |
| Validation | Nest global `ValidationPipe`, DTO/class-validator | Whitelisting, unknown-field rejection and transform enabled in `backend/src/main.ts` |
| Shared data | Website/mobile clients call the same API base; API persists to PostgreSQL | Local health/readiness and public catalogue responses succeeded; CORS allowed Expo Web origin |

## Initial verification results

- Website `npm run lint`: passed.
- Website `npx tsc --noEmit --incremental false`: passed.
- API `npm run lint`: passed.
- API `npx tsc --noEmit --incremental false`: passed.
- Mobile `npx tsc --noEmit --incremental false`: passed.
- `npx prisma validate`: passed.
- `npx prisma migrate status`: 19 migrations found; configured local database schema is up to date.
- Local website, Expo web app, API health, API readiness, Swagger UI/JSON, catalogue endpoints and CORS checks responded successfully.
- Unauthenticated calls to admin and support-protected routes returned HTTP 401.
- No automated unit, integration, or end-to-end test files and no CI workflow files were found.

## Integration and build results

- All 56 documented GET operations were exercised with an appropriate test role; results were HTTP 2xx or expected HTTP 404 for nonexistent test records.
- 23/23 website page routes and 32/32 Expo web routes returned HTTP 200.
- Supplier product submission/review, concurrent checkout, cancellation release, retailer checkout/idempotency, supplier acceptance, delivery, invoice, return/restock, targeted notification and COD refund flows were exercised on the separate audit database.
- Two source issues were fixed: disabled/stale JWT authorization and refund/payment-status reconciliation. Regression checks passed.
- GST math was checked with an 18% product: ₹100 taxable value + ₹18 tax = ₹118 total; invoice CGST/SGST were ₹9 each for the same-state scenario.
- Production builds passed for Next.js and the API; Expo Web static export passed with 32 routes.
- Final test-database checks found no negative/over-reserved offers and no order-total/line-total mismatches across 4 test orders.

## Initial conclusions

The project has a substantial working prototype with a shared backend and database. Core local purchase, inventory, supplier approval, notification, invoice and manual COD refund paths now have isolated API integration evidence. The entire interactive admin UI, every write endpoint, real Android device behavior and provider sandboxes were not exercised. Payment gateway, OTP/SMS, push delivery, cloud image storage, email and carrier services are not implemented/configured as live provider integrations, so production readiness remains incomplete.

The feature matrix records **45 feature groups**: **7 complete for the tested local paths**, **32 partially complete**, **2 not implemented**, and **4 needing external/provider or release configuration**. These counts describe the documented feature groups, not individual buttons or API operations.

See [FEATURE_STATUS.md](FEATURE_STATUS.md), [BUG_REPORT.md](BUG_REPORT.md), [API_INTEGRATION_REPORT.md](API_INTEGRATION_REPORT.md), [DATABASE_AUDIT.md](DATABASE_AUDIT.md), [TESTING_REPORT.md](TESTING_REPORT.md), and [PRODUCTION_READINESS.md](PRODUCTION_READINESS.md) for detailed findings.
