#!/bin/sh
set -eu

: "${PGHOST:?PGHOST is required}"
: "${PGDATABASE:?PGDATABASE is required}"
: "${PGUSER:?PGUSER is required}"
: "${PGPASSWORD:?PGPASSWORD is required}"
: "${BACKUP_S3_BUCKET:?BACKUP_S3_BUCKET is required}"
: "${AWS_REGION:?AWS_REGION is required}"
: "${AWS_ACCESS_KEY_ID:?AWS_ACCESS_KEY_ID is required}"
: "${AWS_SECRET_ACCESS_KEY:?AWS_SECRET_ACCESS_KEY is required}"

case "$BACKUP_S3_BUCKET:$AWS_ACCESS_KEY_ID:$AWS_SECRET_ACCESS_KEY" in
  *REPLACE_*|*example*) echo "Replace the sample off-site backup settings before starting this service." >&2; exit 1 ;;
esac

interval=${BACKUP_INTERVAL_SECONDS:-86400}
prefix=${BACKUP_S3_PREFIX:-agri-one/postgres}
archive_uploads=${BACKUP_ARCHIVE_UPLOADS:-true}
run_once=${BACKUP_ONCE:-false}
if [ "$archive_uploads" != true ] && [ "$archive_uploads" != false ]; then echo "BACKUP_ARCHIVE_UPLOADS must be true or false." >&2; exit 1; fi
if [ "$run_once" != true ] && [ "$run_once" != false ]; then echo "BACKUP_ONCE must be true or false." >&2; exit 1; fi
if [ "$archive_uploads" = true ] && { [ ! -d /data/public-uploads ] || [ ! -d /data/private-uploads ]; }; then
  echo "Upload volumes are missing; refusing to claim a complete backup." >&2
  exit 1
fi

while true; do
  stamp=$(date -u +%Y-%m-%dT%H-%M-%SZ)
  file="/tmp/agri-one-${stamp}.dump"
  assets="/tmp/agri-one-assets-${stamp}.tar.gz"
  target="s3://${BACKUP_S3_BUCKET%/}/${prefix#/}/$(basename "$file")"

  echo "Starting encrypted-transport database backup at ${stamp}"
  pg_dump --format=custom --no-owner --no-privileges --host="$PGHOST" --port="${PGPORT:-5432}" --username="$PGUSER" --dbname="$PGDATABASE" --file="$file"
  if [ -n "${S3_ENDPOINT_URL:-}" ]; then
    aws --endpoint-url "$S3_ENDPOINT_URL" s3 cp "$file" "$target" --only-show-errors
  else
    aws s3 cp "$file" "$target" --only-show-errors
  fi
  rm -f "$file"

  if [ "$archive_uploads" = true ]; then
    asset_target="s3://${BACKUP_S3_BUCKET%/}/${prefix#/}/$(basename "$assets")"
    tar -czf "$assets" -C /data public-uploads private-uploads
    if [ -n "${S3_ENDPOINT_URL:-}" ]; then
      aws --endpoint-url "$S3_ENDPOINT_URL" s3 cp "$assets" "$asset_target" --only-show-errors
    else
      aws s3 cp "$assets" "$asset_target" --only-show-errors
    fi
    rm -f "$assets"
    echo "Uploaded database and upload-archive backups to ${BACKUP_S3_BUCKET}/${prefix}"
  else
    echo "Uploaded database backup to ${BACKUP_S3_BUCKET}/${prefix}; upload archives were explicitly disabled."
  fi

  if [ "$run_once" = true ]; then exit 0; fi
  sleep "$interval"
done
