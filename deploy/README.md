# Self-hosted production deployment

This deployment template runs the Next.js website, NestJS API, PostgreSQL, and Caddy TLS reverse proxy. PostgreSQL data and public/private uploads use persistent Docker volumes. The optional off-site backup worker writes PostgreSQL archives and upload/document archives to a private S3-compatible bucket.

## Values you must provide

1. Select a server with Docker Compose, a static public IP, and enough durable disk for the database and uploaded files.
2. Point the chosen domain's DNS A/AAAA records to that server and allow inbound TCP 80/443. Caddy obtains and renews HTTPS certificates after DNS is correct.
3. Copy `production.env.example` to `production.env` and set the real domain, unique secrets, database password, and public API URL. Use a URL-safe database password (hex is convenient) or percent-encode reserved URL characters in `DATABASE_URL`.
4. Create a private S3 bucket outside the application server. Block public access, enable default encryption and versioning, apply a lifecycle policy, and create a least-privilege key that can write/read only this backup prefix. Set its values in `production.env`.
5. Review the resulting environment file without sharing it or committing it. Generate distinct values with `node -p "require('node:crypto').randomBytes(32).toString('hex')"`; use a 64-character hex value for `PII_ENCRYPTION_KEY` and separate random values for `JWT_SECRET` and `RATE_LIMIT_HASH_SECRET`.

## Start the stack

From the repository root, validate the Compose file, then start the stack:

```sh
docker compose --env-file deploy/production.env -f docker-compose.production.yml config --quiet
docker compose --env-file deploy/production.env -f docker-compose.production.yml up --build -d
```

The API applies Prisma migrations before it starts. Caddy routes `/api/*` and `/uploads/*` to the API and the remaining website paths to Next.js. Swagger is disabled in production. The API is only reachable inside the private Compose network; Caddy is the public entry point.

Start the daily off-site backup worker after the bucket configuration is in place:

```sh
docker compose --env-file deploy/production.env -f docker-compose.production.yml --profile offsite-backups up --build -d
```

The worker writes one custom-format database archive and one archive of public uploads plus private profile/compliance files per day. Monitor `docker compose logs -f api offsite-backup caddy`, the container health checks, `/api/v1/health/ready`, and the admin Activity log. Configure the hosting provider to alert on an unhealthy API/web container, failed backup worker, unavailable readiness probe, or repeated API 5xx/rate-limit events. No third-party monitoring account or alert destination is configured in this repository.

Keep the API's `UPLOADS_DIR`, `PRIVATE_UPLOADS_DIR`, and `DATABASE_BACKUP_DIR` on durable volumes. Private uploads and the S3 bucket must not be public. The bucket should be on separate infrastructure from the app server so a host loss does not remove the off-site copies.

## Recovery outline

1. Provision a replacement host and restore the `production.env` values from the secret manager.
2. Download the newest `agri-one-*.dump` and `agri-one-assets-*.tar.gz` from the private bucket. Restore the database archive into a fresh PostgreSQL database with `pg_restore --no-owner --no-privileges --dbname=<fresh_database> <archive.dump>`.
3. Restore the archive's `public-uploads/` contents into the root of the `public_uploads` volume and `private-uploads/` contents into the root of the `private_uploads` volume. Start the stack against the restored database and confirm readiness and key images/documents before switching DNS.
4. Run and record a restore drill at least quarterly. Retain an older known-good archive until the new host passes checks.

Do not restore with `--clean` into the only production database. Restore to a fresh database first; switching production to that database is a separate, reviewed operation.

## Expo Android release

`mobile/eas.json` has internal APK and production AAB profiles. Connect the project to the organization's Expo account with `npx eas-cli@latest project:init`. EAS can manage Android signing credentials after the account owner confirms them; no keystore is stored in this repository.

Create `preview` and `production` environments in Expo and set `EXPO_PUBLIC_API_URL` and `EXPO_PUBLIC_ADMIN_URL` to the HTTPS site. These values are embedded in the client bundle, so they must not contain secrets. Then run `npx eas-cli@latest build --platform android --profile production`. App-store submission requires the organization's Google Play account and release approval.

## Remaining owner actions

- Supply the real hosting account, domain, DNS, database/password, and S3-compatible bucket credentials.
- Confirm privacy/retention policy for uploaded compliance documents and backup retention.
- Connect Expo/EAS to the organization account and authorize its Android signing credentials.
- Configure the selected hosting provider's alert destination and incident response contacts.
