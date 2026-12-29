# Production backup checklist

## Docker deployment

The `offsite-backup` service is an optional Compose profile. It creates a PostgreSQL custom-format dump once a day by default and archives the configured public and private upload volumes before copying both files to the private S3-compatible bucket.

1. Set `BACKUP_S3_BUCKET`, `AWS_REGION`, and least-privilege `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` in the server-only production environment.
2. Keep the bucket private and enable server-side encryption and a retention policy at the bucket provider.
3. Start the profile with `docker compose --profile offsite-backups up -d offsite-backup`.
4. Check the backup service logs for the daily successful upload message. Do not paste environment values into logs or tickets.
5. Periodically restore a downloaded dump into a separate non-production database with `pg_restore --list` and a controlled restore drill.

## Render Free

Render Free filesystems are ephemeral. `/data/private-backups` and `/data/private-uploads` on a Free web service are not durable backup storage. The admin backup download route writes to `DATABASE_BACKUP_DIR`, so treat it as temporary on Render Free.

Use the managed PostgreSQL provider's backup feature and keep an independent offsite copy in private object storage. The Compose backup service is not automatically created by a Render web service. Render Cron Jobs have no persistent disk and are not available on the Free plan. On a paid plan, a Cron Job can use the backup Dockerfile with `BACKUP_ONCE=true` and `BACKUP_ARCHIVE_UPLOADS=false`, plus `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER`, `PGPASSWORD`, the bucket and its least-privilege credentials. Schedule it daily and verify one backup and a restore into a separate non-production database before relying on it.

`BACKUP_ARCHIVE_UPLOADS=false` backs up only PostgreSQL. The Cron Job cannot see files on the web service's ephemeral filesystem. Store private uploads in durable object storage or provide a separate verified offsite archive before claiming file backup coverage. Product images already stored in Cloudinary do not need to be copied by this job.

Never run a restore against production as a verification step.
