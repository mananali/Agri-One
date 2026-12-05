# App, API, and admin integration audit

Checked: 2026-12-05 (Asia/Kolkata)

## Connected flows

- The mobile app signs in and registers through the API, then uses the API for the live catalogue, categories, brands, promotions, admin-configured mobile home sections, and offer posters.
- Retailer checkout, saved delivery addresses, orders, invoices, returns, retailer shop stock, business details, certificate requests, wallet data, support tickets, and in-app notifications use API endpoints.
- Supplier product submissions, supplier order decisions, and seller stock updates use API endpoints.
- The web `/admin` panel uses the shared API and database for its management modules. The mobile admin workspace now also loads the admin overview, pending business and product reviews, users, and orders from the API; its actions use the same admin endpoints. The full web panel remains available for the larger modules.
- The API allows the local Expo Web origin (`http://localhost:8081`). During this check, health and the mobile catalogue/home endpoints returned HTTP 200 with the expected CORS origin.

## Work completed

The mobile admin screen previously bypassed its in-app API management UI and only showed a link to the web admin panel. Its loader also did not fetch admin data, leaving that UI unreachable. It now loads data according to the signed-in admin's permissions and provides working in-app actions for business verification, product approval, account status, order acceptance/cancellation, and catalogue creation. The full web admin link is still available for finance, purchases, delivery, reports, settings, and other modules.

Order controls in the mobile admin screen now offer only the statuses accepted by the API workflow, instead of showing dispatch and delivery actions that the admin status endpoint rejects.

## Local-only or provider-dependent behavior

- Wishlist and recently viewed products are saved on the device; they are not shared across devices or exposed in the admin panel.
- A sample catalogue can appear when no live catalogue is available. Sample offers cannot be checked out.
- Account notification preferences are local to the device. Push notification delivery needs a provider integration.
- Opening the full web admin panel from the app requires signing in in the browser too; the app's secure token is not copied into the browser session.
- Public marketing pages and non-admin role workspace previews on the website still contain demo/sample content. The main web admin panel and mobile marketplace flows use the API.

## Verification

- `mobile`: `npx tsc --noEmit` passed.
- `backend`: `npm run typecheck` passed.
- Repository root: `npm run lint` passed.
- API health, products, categories, brands, promotions, mobile home sections, and mobile home posters returned HTTP 200 from the running local API.
