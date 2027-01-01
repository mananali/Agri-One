FROM node:22-alpine AS production-dependencies
WORKDIR /app
COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN npm ci --omit=dev && npx prisma generate

FROM node:22-alpine AS builder
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY prisma ./prisma
COPY nest-cli.json tsconfig.json ./
COPY src ./src
COPY scripts ./scripts
RUN npx prisma generate && npm run build && test -f dist/src/main.js

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production PORT=3001
RUN apk add --no-cache postgresql17-client su-exec
COPY --from=builder /app/package.json /app/package-lock.json ./
COPY --from=production-dependencies /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/prisma ./prisma
COPY deploy/api-entrypoint.sh /usr/local/bin/api-entrypoint
RUN chmod 755 /usr/local/bin/api-entrypoint
EXPOSE 3001
ENTRYPOINT ["/usr/local/bin/api-entrypoint"]
HEALTHCHECK --interval=30s --timeout=5s --start-period=90s --retries=3 CMD node -e "const p=process.env.PORT||'3001';fetch('http://127.0.0.1:'+p+'/api/v1/health/ready').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
