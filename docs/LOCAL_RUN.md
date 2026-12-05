# Local run notes

Updated: 2026-12-05 (Asia/Kolkata)

## Running services

| Service | Address | Status |
| --- | --- | --- |
| Website (Next.js) | http://localhost:3000 | Running; homepage returned HTTP 200 |
| Mobile app (Expo Web) | http://localhost:8081 | Running; page returned HTTP 200 |
| API (NestJS) | http://localhost:3001/api/v1 | Running; health returned `ok` |
| PostgreSQL | localhost:5432 | Connected; API readiness returned `ready` |

The website, API, database, and mobile app were started for this local session. Open the website and Expo Web URLs in Chrome to use them. Chrome is already running on this computer. The attempt to open these pages from the coding environment was rejected by its command policy, so the pages were not opened automatically.

See [API and admin integration audit](API_INTEGRATION_AUDIT.md) for which app modules use the API and which features remain device-local or demo-only.

See [Admin console design update](ADMIN_DESIGN.md) for the grouped menu structure and visual system.

## Start commands

Run each command from the indicated project folder in its own terminal:

```powershell
# Repository root: my-app
npm run dev

# my-app/backend
npm run start:dev

# my-app/mobile
npx expo start --web --port 8081
```

PostgreSQL must be available before starting the API. Stop each foreground service with `Ctrl+C` in its terminal.

## Session logs

- Website: `.run-logs/web-current.out.log` and `.run-logs/web-current.err.log`
- API: `.run-logs/api-current.out.log` and `.run-logs/api-current.err.log`
- Expo Web was started in a terminal session; its output is in that session.
