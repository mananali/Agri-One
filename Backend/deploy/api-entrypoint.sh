#!/bin/sh
set -eu

UPLOADS_DIR=${UPLOADS_DIR:-/data/uploads}
PRIVATE_UPLOADS_DIR=${PRIVATE_UPLOADS_DIR:-/data/private-uploads}
DATABASE_BACKUP_DIR=${DATABASE_BACKUP_DIR:-/data/private-backups}
mkdir -p "$UPLOADS_DIR" "$PRIVATE_UPLOADS_DIR" "$DATABASE_BACKUP_DIR"
chown node:node "$UPLOADS_DIR" "$PRIVATE_UPLOADS_DIR" "$DATABASE_BACKUP_DIR"

exec su-exec node sh -c 'npx prisma migrate deploy && node dist/src/main.js'
