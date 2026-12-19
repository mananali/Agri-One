# Agri-One developer guide

Agri-One is a B2B agriculture marketplace. The Next.js website/admin panel and Expo mobile app use one NestJS API and PostgreSQL database. This README is the main setup, code map, debugging and release guide. Keep `AGENTS.md` separately: Next.js may regenerate it and development tools use its project instructions.

## Applications

| Part | Technology | Main use |
| --- | --- | --- |
| Website/admin | Next.js, React | Public pages, retailer web flows, responsive admin panel |
| Mobile | Expo, React Native, Expo Router | Retailer marketplace, supplier actions and limited admin actions |
| API | NestJS, Prisma | Auth, catalogue, stock, checkout, orders and admin workflows |
| Database | PostgreSQL | Shared users, organizations, products, inventory, orders and finance |

The admin panel is primarily the website at `/admin`. Finance and ERP management are in the web admin.

## Run locally

Use three terminals. Start PostgreSQL before the API.

### API and PostgreSQL

Fresh local setup from PowerShell:

```powershell
cd C:\Users\HP\Desktop\AGRO1\my-app\backend
Copy-Item .env.example .env
docker compose up -d postgres
npm install
npx prisma generate
npm run db:deploy
npm run db:seed
npm run start:dev
```

Put local secrets in `backend/.env`; never commit it. For an existing database, don't reseed or reset unless you intend to change its data. API base: `http://localhost:3001/api/v1`.

- Liveness: `http://localhost:3001/api/v1/health`
- Database readiness: `http://localhost:3001/api/v1/health/ready`
- Swagger in development: `http://localhost:3001/api/docs`

### Website

From the repository root:

```powershell
npm install
npm run dev
```

Open `http://localhost:3000` or the address printed by Next.js if it selects another port.

### Expo on a phone

From a third terminal:

```powershell
cd C:\Users\HP\Desktop\AGRO1\my-app\mobile
npm install
npx expo start --lan --port 8082
```

Expo prints a QR code; scan it in Expo Go. Keep the phone and computer on the same Wi-Fi. Tunnel mode (`npx expo start --tunnel`) needs a working ngrok connection and may time out on some networks. Stop a foreground service with `Ctrl+C` in its terminal.

On a physical phone, the API address must be reachable from the phone; `localhost` on a phone means the phone itself. If the API is on another host, set `EXPO_PUBLIC_API_URL` in `mobile/.env.local` to its reachable address.

### Local test login

Test retailer login is development-only and must remain disabled in production. Configure `ENABLE_TEST_RETAILER_LOGIN`, `TEST_RETAILER_PHONE`, and optionally `TEST_RETAILER_EMAIL` in `backend/.env`; use `EXPO_PUBLIC_TEST_RETAILER_PHONE` in `mobile/.env.local` to prefill it. The user must be active and its retailer organization approved. Never commit test credentials.

## Code map

```text
app/                          Next.js routes, layouts and error screens
components/                    Website and admin UI
components/admin/navigation.ts Admin menu, groups and displayed permission map
lib/                           Website API clients and shared helpers
mobile/app/                    Expo Router screens; file names define URLs
mobile/components/             Reusable mobile UI and error screen
mobile/src/                    Mobile API, app state, theme and helpers
backend/src/modules/           API features grouped by business area
backend/src/common/            Shared guards and API error handling
backend/prisma/schema.prisma   Database models
backend/prisma/migrations/     Versioned database changes
AGENTS.md                      Framework/tool instructions; keep this file
```

| Change | Start here |
| --- | --- |
| Website page/URL | `app/<route>/page.tsx` |
| Website/admin UI | `components/`; admin entry: `components/AdminControlPanel.tsx` |
| Admin menu | `components/admin/navigation.ts`; API permission enforcement: `backend/src/common/roles.guard.ts` |
| Mobile screen | `mobile/app/` |
| Reusable mobile UI | `mobile/components/` |
| Mobile API/session/cart | `mobile/src/api.ts`, `mobile/src/store.tsx` |
| API route | `backend/src/modules/<feature>/<feature>.controller.ts` |
| Input validation | `backend/src/modules/<feature>/<feature>.dto.ts` |
| Business logic | `backend/src/modules/<feature>/<feature>.service.ts` |
| Database model | `backend/prisma/schema.prisma`, then add a migration |

Keep network calls in the platform API client, validation in DTOs, business rules in services and database access behind Prisma. Next.js and Expo Router need routes to stay in `app/` and `mobile/app/`; put shared UI/logic in nearby feature files.

```text
Screen -> platform API client -> Nest controller/DTO -> service -> Prisma/PostgreSQL
```

Web API config starts in `lib/api-base.ts`; mobile API requests start in `mobile/src/api.ts`.

## Core business rules

- Keep supplier marketplace stock and Agri-One-owned stock distinguishable across catalogue, checkout, inventory and finance.
- One retailer order can split into fulfilments by seller/source. Checkout reserves stock transactionally; cancellation releases reservations, and successful delivery finalizes them.
- Repeated checkout/payment/receipt writes must use their existing idempotency rules. Order lines retain price and tax snapshots so later catalogue edits don't rewrite invoices.
- Scope organization data and protected actions by the current role/permissions. A delivery PIN is collected for the address; it is not a product visibility restriction.
- Never treat COD/manual finance records as online payment processing.

## Debug an issue

1. Note the screen, action, account role, exact message and time.
2. Website: browser DevTools and Next terminal. Mobile: Expo terminal and device log. API: backend terminal.
3. For a 5xx response, record its `requestId`; search it in backend logs or the admin Activity/Error screen.
4. Trace controller -> DTO -> service. If stored data is wrong, check the Prisma model and migration.
5. Never log passwords, bearer tokens, OTPs, private documents or full personal records.

Website route/root fallbacks are `app/error.tsx` and `app/global-error.tsx`; Expo's fallback is `mobile/components/AppErrorBoundary.tsx`. They allow retry and show details in development, but do not fix the cause. API errors are centralized in `backend/src/common/api-exception.filter.ts`.

## Code checks

Run from the repository root:

```powershell
npm run check:web
npm run check:mobile
npm run check:api
npm run check:all
```

These commands run lint/typecheck, not integration or end-to-end tests. CI also runs production builds and an Expo web export. Open the changed user flow after checks.

## Current status and known limits

The last recorded isolated workflow audit is 2026-12-09. On 2026-12-19, `npm run check:all` passed for website, mobile and API.

Verified locally on isolated data: retailer registration/login, cart/checkout/idempotency, stock reservation/cancellation, order/invoice, supplier acceptance, delivery/COD bookkeeping, product approval, return/restock, in-app notification, admin role isolation and a disposable backup/restore drill. This does not mean every admin screen or valid write request was exercised; a full Android release-device test is not recorded.

Still incomplete or requiring more verification:

- Admin modules exist, but all role/permission combinations and full UI workflows need systematic checking.
- Retailer profile/document flows and supplier rejection paths need more coverage.
- OTP/SMS, email delivery, password reset, refresh tokens, online payment/webhooks, push and carrier/maps integrations are not complete/configured.
- Payments support COD/manual records only. The wallet is not a live payment wallet.
- Wishlist/recently viewed are device-local. Public marketing pages and some role previews still use sample content; sample offers cannot be checked out.

Large files to split gradually by feature: `components/AdminControlPanel.tsx`, `components/AgriSite.tsx`, `mobile/src/store.tsx`, `app/agri.css`, `backend/src/modules/admin/admin.service.ts`, and `erp.service.ts`.

## Database changes

1. Edit `backend/prisma/schema.prisma`.
2. From `backend/`, create a named migration with `npx prisma migrate dev --name <short-description>`.
3. Review generated SQL. Apply committed migrations with `npm run db:deploy` in the target environment.

Don't edit generated Prisma client files or reset a database with data you need.

## Production release checklist

Production deployment files exist, but production has not been launched. Before launch:

- Provision server, domain/DNS, PostgreSQL and HTTPS origins.
- Store secrets outside Git: `JWT_SECRET` (32+ random characters), `PII_ENCRYPTION_KEY` (64 hex characters), and `RATE_LIMIT_HASH_SECRET` (32+ random characters).
- Set `NODE_ENV=production`, `DATABASE_URL`, `FRONTEND_ORIGINS`, `NEXT_PUBLIC_API_URL`, `EXPO_PUBLIC_API_URL`, and `EXPO_PUBLIC_ADMIN_URL` for the real HTTPS services. Keep test login disabled.
- Configure durable public/private uploads and database backups. For off-site backups, configure a private S3-compatible bucket with encryption, versioning, restricted credentials and lifecycle policy; test restore.
- Configure hosting alerts/incident contacts and complete legal/business review of privacy, terms, invoice fields, retention and refunds.
- Connect `mobile/` to the organization's Expo account, configure EAS preview/production URLs, approve Android signing, then build and test APK/AAB.
- Validate/deploy Compose on the selected host; verify `/api/v1/health/ready` and restore capability.

After creating `deploy/production.env` from `deploy/production.env.example`, run at the repository root:

```powershell
docker compose --env-file deploy/production.env -f docker-compose.production.yml config --quiet
docker compose --env-file deploy/production.env -f docker-compose.production.yml up --build -d
```

Start the optional off-site backup worker only after configuring private bucket credentials:

```powershell
docker compose --env-file deploy/production.env -f docker-compose.production.yml --profile offsite-backups up --build -d
```

After Expo account and EAS environments are configured:

```powershell
npx eas-cli@latest project:init
npx eas-cli@latest build --platform android --profile production
```

Never commit `backend/.env`, `mobile/.env.local`, `deploy/production.env`, credentials, signing keys or user data.

## Admin visual system

The admin menu has 14 top-level items: Dashboard, Orders, Retailers, Products & Inventory, Purchases, Finance, Delivery, Returns, Reports, Promotions, Notifications, Staff & Access, Activity log and Settings. Related sections and finance sub-sections are defined in `components/admin/navigation.ts`; API access is enforced separately by the server.

Website styles are in `app/agri.css`; mobile colors and typography are in `mobile/src/theme.ts` and `mobile/src/typography.ts`. Shared design colors include green `#16803C`, orange `#F28C28`, canvas `#F3F5F4` and text `#202A24`.

## Demo image attribution

Keep these source references if bundled demo assets remain in the project.

| Local image | Source |
| --- | --- |
| `fertilizer-urea.webp` | [OmniFert Urea](https://www.modernghana.com/news/1114056/statement-from-omnifert-limited-on-the-support.html) |
| `fertilizer-npk.webp` | [YaraMila NPK](https://zemlya-company.com.ua/yara-mila-10-24-24-yara-mila-hranulovane/) |
| `fertilizer-dap.webp` | [SABIC DAP](https://mygarden.com.sa/en/BrqjYKj) |
| `fertilizer-field.webp` | [Fertilizer in crop field](https://www.infobae.com/america/mundo/2026/03/28/el-bloqueo-irani-del-estrecho-de-ormuz-provoco-una-escasez-mundial-de-fertilizantes-y-amenaza-los-precios-de-los-alimentos/) |
| `fertilizer-urea-field.webp` | [Urea fertilizer](https://www.manomano.fr/p/fertilizante-nitrogenado-urea-46-saco-5-kg-fertilizante-nitrogenado-urea-46-saco-5-kg-fertilizante-nitrogenado-urea-46-sa-28083125) |
| `seed-indam.webp` | [Indam tomato seed](https://www.bighaat.com/products/iahs-tomato-indam-1006) |
| `seed-variety.webp` | [Vegetable seeds](https://www.multitanks.com/es/paquetes-de-semillas/2489-paquete-de-5-sobres-de-semillas-vegetales-organicas-3760285967777.html) |
| `seed-packets.webp` | [Seed packet assortment](https://www.visioncounter.com/tomato-seed-vision-counting-packing-machine_p20.html) |
| `seed-shelf.webp` | [Seed shelves, Annie Spratt](https://unsplash.com/photos/shelves-are-filled-with-packets-of-seeds-ra7YzZkyk64) |
| `seed-hands.webp` | [Seeds in hand, Anna Ansone](https://unsplash.com/photos/a-person-holding-a-handful-of-seeds-in-their-hand-T6vDwqRiuZM) |
| `pesticide-bighaat.webp` | [Hamla insecticide](https://www.bighaat.com/products/hamla-insecticide) |
| `pesticide-filban.webp` | [Filban insecticide](https://www.tradeindia.com/products/filban-chlorpyriphos-20-ec-insecticide-c8465424.html) |
| `pesticide-hamla.webp` | [Hamla 550](https://www.agriplexindia.com/products/hamla-550-insecticides-chlorpyriphos-50-cypermethrin-5-ec) |
| `pesticide-hamla2.webp` | [Hamla 550 container](https://www.raghaventerprises.org/) |
| `pesticide-field.webp` | [Pesticide application, Siwawut Phoophinyo](https://unsplash.com/photos/a-group-of-people-in-a-field-spraying-pesticide-on-crops-_y0JjyV1S9U) |
