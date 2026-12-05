# API integration report

## Contract inventory

Swagger at `/api/docs` describes 108 paths and 128 operations: 56 GET, 31 POST, 32 PATCH, 4 PUT and 5 DELETE. The implementation is organized into these controllers:

| Controller | Declared routes |
|---|---:|
| Admin | 53 |
| Admin ERP | 22 |
| Admin notifications | 2 |
| Auth | 16 |
| Catalogue | 11 |
| Health | 2 |
| Orders | 14 |
| Retailer stock | 4 |
| Support | 4 |
| **Total** | **128** |

## Integration checks

| Check | Result |
|---|---|
| Health and readiness | HTTP 200 |
| Products, categories, brands, promotions, category cards, offer posters, mobile-home settings | HTTP 200 |
| Expo Web CORS origin | `http://localhost:8081` allowed |
| Unauthenticated admin overview/access | HTTP 401 |
| Unauthenticated support administration | HTTP 401 |
| Swagger UI and JSON | HTTP 200 |
| DTO validation | Global whitelist, transform, and rejection of non-whitelisted input configured in `backend/src/main.ts` |

These checks establish local read connectivity and default authentication protection. They do not establish that every mutation, permission combination, or failure case works.

## Isolated operation tests completed

- All 56 GET operations in Swagger were called with a role-appropriate test token where required. All returned 2xx or the expected 404 for a deliberately missing test resource; no unexpected 401, 403 or 5xx remained.
- 19 distinct write-route patterns were exercised, including registration/login, admin user status, supplier product/stock, admin review, notification publication, cart, checkout, supplier fulfillment decision, admin delivery, invoice, return review, finance refund, admin product and invoice settings.
- Supplier token could not access admin overview (403). A second retailer could not read another retailer's order (403).
- A disabled account token could not access `/orders` after the guard fix (401).
- Repeated checkout with the same idempotency key returned the same order; concurrent requests against stock 6 produced one success and one rejection.
- COD refunds reconciled payment to partial/full refunded states; retry with the same idempotency key created no duplicate refund row.
- These are local API checks, not exhaustive behavioral tests for every one of the 128 operations. Multipart upload validation and provider callbacks remain unverified.

## API groups

- Auth/profile/compliance: registration, login, current user, shop/business data, private document uploads/downloads, certificate requests and wallet.
- Catalogue: public categories, brands, promotions, cards, mobile-home sections, products; supplier product submission and stock update.
- Orders: server cart, address book, checkout, order history/details, invoice, return requests, supplier fulfillment decision.
- Retailer stock and support-ticket APIs.
- Admin: organization verification, document/certificate/return review, catalogue management, users, orders, inventory, deliveries, payments, reports, notifications, settings, promotions and mobile-home management.
- Admin ERP: purchases/receipts, finance accounts/collections/payments/refunds/expenses, staff, activity/errors, database backups and returns/inventory adjustments.

## Production configuration gaps

The web and mobile clients have configurable API base URLs. Production must supply HTTPS origins, a production PostgreSQL URL, JWT/PII encryption keys, upload/backup storage, and provider configuration. COD/manual records exist; no online gateway, signed payment webhook, OTP/SMS, email, push, map, or carrier adapter was verified.
