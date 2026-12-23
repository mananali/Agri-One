# Agri-One developer guide

The project is organized into three application folders. Open the repo root in VS Code; edit and run each app from its own folder.

## Folder map

```text
my-app/
├── Frontend/                 Next.js website and admin panel
│   ├── app/                  Routes and pages
│   ├── components/           Website and admin UI
│   ├── lib/                  Website API clients and helpers
│   └── public/               Images and static files
├── Backend/                  NestJS API and PostgreSQL setup
│   ├── src/modules/          API features
│   ├── prisma/               Database schema, seed and migrations
│   └── deploy/production/    Production Docker Compose and Caddy
├── mobile/                   Expo / React Native app
│   ├── app/                  App screens and routes
│   ├── components/           Reusable mobile UI
│   └── src/                  API, state and app helpers
├── .github/workflows/        CI runs from the repository root
├── AGENTS.md                 Project instructions for coding tools
└── README.md                 This guide
```

## Start the project locally

Use three terminals. Install dependencies once in each app folder. Start PostgreSQL before the API.

### 1. Backend and database

```powershell
cd C:\Users\HP\Desktop\AGRO1\my-app\Backend
Copy-Item .env.example .env
docker compose up -d postgres
npm install
npx prisma generate
npm run db:deploy
npm run db:seed
npm run start:dev
```

Keep local secrets in `Backend/.env`; never commit it. For an existing database, don't reseed or reset unless you intend to change its data.

- API: `http://localhost:3001/api/v1`
- Health: `http://localhost:3001/api/v1/health/ready`
- Swagger: `http://localhost:3001/api/docs`

### 2. Website and admin panel

```powershell
cd C:\Users\HP\Desktop\AGRO1\my-app\Frontend
npm install
npm run dev
```

Open `http://localhost:3000`. Keep website configuration in `Frontend/.env.local`.

### 3. Expo mobile app

```powershell
cd C:\Users\HP\Desktop\AGRO1\my-app\mobile
npm install
npx expo start --lan --port 8085
```

Scan the QR code in Expo Go. Keep the phone and computer on the same Wi-Fi. On a phone, `localhost` means the phone itself; set `EXPO_PUBLIC_API_URL` in `mobile/.env.local` to an API address reachable from the phone. Tunnel mode may need an Expo login and a working ngrok connection.

Stop a foreground server with `Ctrl+C` in that server's terminal.

## Where to make a change

| Work | Start here |
| --- | --- |
| Website page or route | `Frontend/app/<route>/page.tsx` |
| Website/admin UI | `Frontend/components/` |
| Website API calls | `Frontend/lib/` |
| Admin menu | `Frontend/components/admin/navigation.ts` |
| Mobile screen | `mobile/app/` |
| Reusable mobile UI | `mobile/components/` |
| Mobile API, login and cart state | `mobile/src/` |
| API endpoint | `Backend/src/modules/<feature>/` |
| API validation | `Backend/src/modules/<feature>/*.dto.ts` |
| API business rules | `Backend/src/modules/<feature>/*.service.ts` |
| Database model or migration | `Backend/prisma/` |

Request flow:

```text
Frontend or mobile -> API client -> Backend controller/DTO -> service -> Prisma -> PostgreSQL
```

Keep validation in DTOs, business rules in services and database access behind Prisma. Keep the Next.js and Expo route folders (`Frontend/app` and `mobile/app`) in place so their routers can find screens.

## Checks

From `Frontend/`:

```powershell
npm run check:all
```

This runs frontend lint/typecheck, mobile typecheck and backend lint/typecheck. To check one app, run its scripts from that app's folder:

```powershell
# Frontend
npm run lint
npm run typecheck

# Backend
npm run check

# Mobile
npm run check
```

CI also builds the website, API container and Expo web export.

## Production deployment files

Production deployment assets live in `Backend/deploy/production/`. Copy `production.env.example` to `production.env`, fill in secrets, then run these from the repository root:

Cloudinary setup, supported API routes, Render environment names, and image limits are documented in [Backend/deploy/cloudinary.md](Backend/deploy/cloudinary.md).

```powershell
docker compose --env-file Backend/deploy/production/production.env -f Backend/deploy/production/docker-compose.production.yml config --quiet
docker compose --env-file Backend/deploy/production/production.env -f Backend/deploy/production/docker-compose.production.yml up --build -d
```

The `production.env` file is local and must never be committed. Configure production URLs, strong secrets, backups and HTTPS before release. Mobile release builds also require Expo/EAS project and Android signing setup.

## Safety and data rules

- Keep test retailer login disabled in production; never commit credentials, OTPs, signing keys or user data.
- Scope organization data and protected actions by the current role and permissions.
- Preserve stock reservations, order price/tax snapshots and idempotency rules when editing checkout or order flows.
- COD/manual finance records are not online payment processing.
- Don't reset or reseed a database that contains data you need.
