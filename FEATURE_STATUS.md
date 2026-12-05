# Feature status

Status reflects verified implementation in this audit. UI presence alone is not treated as proof that a workflow is complete. Items marked partially complete need end-to-end or permission-specific checks.

## Admin website

| Menu / module | Status | Evidence / remaining verification |
|---|---|---|
| Dashboard | Partially Complete | Reads API overview/business dashboard; verify role permissions and data against isolated records. |
| Orders | Partially Complete | List/status/fulfillment flows exist; test checkout through delivery and stock restoration. |
| Retailers | Partially Complete | Organization verification and account actions exist; test validation and tenant isolation. |
| Products & Inventory | Partially Complete | Catalogue and stock APIs exist; verify create/edit/archive and movement consistency. |
| Purchases | Partially Complete | ERP purchase, approval and receipt APIs exist; verify idempotency and stock receipt. |
| Finance | Partially Complete | Manual collections, supplier payments, expenses and refunds exist; no gateway settlement. |
| Delivery | Partially Complete | Shipment/status endpoints exist; carrier integration is external/unconfigured. |
| Returns | Partially Complete | Request/review and manual finance refund paths exist; verify status, refund and restock relationship. |
| Reports | Partially Complete | Aggregate APIs and dashboard panels exist; verify calculations against test records. |
| Promotions | Partially Complete | Campaigns and home-offer poster workspace use shared API data; verify schedule and checkout rules. |
| Notifications | Partially Complete | In-app records/inbox exist; push delivery is not configured. |
| Staff & Access | Partially Complete | Staff roles and admin permissions exist; test each permission boundary and revoked sessions. |
| Activity Log | Partially Complete | Audit/error listing APIs exist; verify coverage and sensitive-field filtering. |
| Settings | Partially Complete | Platform settings and mobile-home settings exist; verify persistence and malformed values. |
| Inventory Movements | Partially Complete | Movement and adjustment APIs exist; test every stock transition. |
| Supplier Directory | Partially Complete | Supplier listing exists; verify scoped access and search. |
| Payment Ledger | Partially Complete | Finance ledger exists; test totals and duplicate handling. |
| Offers & Promotions | Partially Complete | Uses the shared offer/promotion APIs and existing admin workspace; verify distinction from the main Promotions entry without changing menus. |
| All User Accounts | Partially Complete | Account listing/status/permission endpoints exist; verify pagination and isolation. |
| Support Tickets | Partially Complete | Retailer/support list and update APIs exist; verify status permissions and error states. |
| Categories & Brands | Partially Complete | Create/update/status endpoints exist; verify duplicate validation and storefront refresh. |
| Homepage Card Images | Partially Complete | Upload/list APIs exist; verify actual file validation and public rendering. |
| Mobile App Home | Partially Complete | Product sections, top-selling settings and posters exist; verify app refresh after edits. |

The 14 primary and 9 additional menu entries are present in `components/AdminControlPanel.tsx`. No menu was removed or renamed.

## Retailer app

| Feature group | Status | Evidence / limits |
|---|---|---|
| Registration and email/password login | Complete (local API flow) | Registration, test login, persisted test account and session were verified in the isolated database. OTP/email verification remains absent. |
| OTP verification / password reset / token refresh | Not Implemented | No OTP, reset, or refresh-token provider/API flow found. |
| Session/profile/business documents | Partially Complete | Profile, shop, encrypted business data, compliance documents and certificate APIs exist; test file ownership and review. |
| Catalogue, category, brand, search and product details | Partially Complete | Live API integration and sample fallback exist; fallback samples are not purchasable. |
| Cart, addresses and checkout | Complete (local API flow) | Server cart, idempotent checkout, concurrent reservation and cancellation release were verified in the isolated database. |
| Order history, tracking and invoice | Complete (local API flow) | Supplier acceptance, delivery transitions, COD payment, order read and invoice persistence were verified. |
| Return/refund | Partially Complete | Return completion/restock and manual COD refund/payment states were verified. Gateway refunds and return-condition rules remain absent. |
| Wishlist/recently viewed | Partially Complete | Device-local state only; not synchronized across devices. |
| Shop stock, wallet, payment history and support | Partially Complete | API-backed screens/endpoints exist; wallet is not a live payment wallet. |
| In-app notifications | Complete (local inbox flow) | A targeted retailer announcement appeared in the retailer inbox. Push delivery requires a provider. |

## Supplier and admin mobile

| Feature | Status | Evidence / limits |
|---|---|---|
| Supplier registration and verification | Partially Complete | Registration and admin verification endpoints exist; no OTP/SMS verification. |
| Supplier product submission/approval/stock | Complete (local API flow) | A supplier submitted a product, admin approved it, it appeared publicly, and supplier stock was updated. |
| Supplier order accept/reject | Complete (local acceptance flow) | Supplier accepted its own test fulfillment; delivery and inventory settled successfully. Rejection variants still need a separate case. |
| Supplier purchase/payment records | Partially Complete | Purchase/payables are admin ERP functions; supplier-facing records need workflow verification. |
| Supplier restriction from admin-only APIs | Complete (tested route) | Supplier access to `/admin/overview` returned HTTP 403. Other permission combinations remain untested. |
| Admin mobile data/actions | Partially Complete | Existing mobile workspace has API-backed admin actions; full finance/ERP work remains in web admin. |

## External and deployment features

| Feature | Status |
|---|---|
| COD and manual receipt bookkeeping | Partially Complete |
| Online payment gateway and signed webhook | Not Implemented |
| OTP/SMS, email delivery, push notifications | Needs External Configuration |
| Cloud image/document storage | Needs External Configuration |
| Logistics carrier and maps/location | Needs External Configuration |
| Production hosting, HTTPS/domain, monitoring and release APK/AAB | Needs External Configuration |

See [PRODUCTION_READINESS.md](PRODUCTION_READINESS.md) for required actions.
