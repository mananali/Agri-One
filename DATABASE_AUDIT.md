# Database audit

## Technology and schema

- PostgreSQL 17 with Prisma 6 (`backend/prisma/schema.prisma`).
- 39 models and 22 enums cover organizations/users, KYC, addresses, wallets, catalogue/offers, retailer carts, orders/fulfillments/returns, invoices/tax snapshots, stock movements, shipments, payments, audit/error logs, notifications, promotions, purchasing, cash accounts, receipts, finance transactions and backups.
- 19 migration directories are present. `npx prisma validate` passed and `npx prisma migrate status` reported the configured local schema up to date.
- The current local `.env` target was verified as a localhost PostgreSQL database. Connection strings and credentials are intentionally excluded from this report.

## Integrity mechanisms observed

- Prisma relations provide foreign keys and declared delete behavior.
- Unique constraints cover user email/phone, organization GSTIN, product slug, category/brand names and slugs, supplier SKU, offer service area, retailer/product stock, retailer/offer cart, order number/confirmation code, retailer/idempotency key and payment/finance/purchase receipt idempotency keys.
- Checkout uses a database transaction with serializable isolation, stock reservation updates and retry/conflict handling. Purchase receipt, finance and inventory paths also use transactions and idempotency keys.
- Monetary fields use PostgreSQL Decimal columns; order lines retain product/tax snapshots and invoice totals are derived from saved order records.

## Gaps to verify or address

- No automated repository test suite exists for negative stock, concurrent oversell, cancellation release, duplicate payments, return restock, or invoice-total reconciliation; selected cases were verified manually in the isolated audit database below.
- The schema does not express every business invariant as a database CHECK constraint; correctness therefore depends on transactional service code. Verify all paths with isolated test data.
- Existing local data was not counted or changed. No orphan/duplicate production-data claim is made.
- A separate test database must be used for seed and write workflows. Do not run `db:seed`, `admin:create`, migration reset, or destructive cleanup against a production URL.

## Test-database results

An isolated local database named `agri_one_audit_test_20261205_7a04c654` was created for this audit. All 19 migrations applied and the seed/admin bootstrap completed. Only this database received test writes.

| Check | Result |
|---|---:|
| Retailer organizations | 2 |
| Supplier organizations | 1 |
| Products | 17 |
| Orders | 4 |
| Returns | 1 |
| Payments | 4 |
| Financial transactions | 7 |
| Inventory movements | 11 |
| Negative or over-reserved offers | 0 |
| Order total vs. summed line-total mismatches | 0 |

Verified: order retry idempotency; one-winner concurrent reservation with no oversell; cancellation releases reservation; delivery consumes stock; completed return restores stock; COD collection creates a paid payment and receipt; full/partial refunds update payment status; and GST invoice totals reconcile for a ₹100 taxable line at 18% tax (₹118 grand total, ₹9 CGST + ₹9 SGST). Results apply only to exercised test data and paths; no claim is made about production records.
