# syntax=docker/dockerfile:1

# ==============================================================================
# Babar Community NestJS API — Production Multi-Stage Dockerfile
# Supports: pnpm workspace build, Prisma ORM + migrate deploy, Playwright PDF
# generation (Chromium + Noto English/Gujarati/Hindi fonts), and S3/R2 storage.
# ==============================================================================

FROM node:22-bookworm-slim AS base
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN corepack enable && corepack prepare pnpm@11.15.1 --activate
WORKDIR /app

# --- Stage 1: Install dependencies & build workspace packages + API ---
FROM base AS builder
RUN apt-get update && apt-get install -y --no-install-recommends \
  python3 make g++ openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY packages/shared-types/package.json ./packages/shared-types/
COPY packages/validation/package.json ./packages/validation/
COPY packages/config/package.json ./packages/config/
COPY apps/api/package.json ./apps/api/
COPY prisma/schema.prisma ./prisma/

RUN pnpm install --frozen-lockfile --filter @babar/api... --filter babar-community

COPY packages ./packages
COPY prisma ./prisma
COPY apps/api ./apps/api

RUN pnpm exec prisma generate --schema=prisma/schema.prisma \
  && pnpm --filter @babar/shared-types build \
  && pnpm --filter @babar/validation build \
  && pnpm --filter @babar/api build

# Deploy standalone pruned production bundle for @babar/api
RUN pnpm --filter @babar/api deploy --prod --legacy /app/deployed-api

# --- Stage 2: Minimal hardened runtime with Chromium & Indic fonts ---
FROM node:22-bookworm-slim AS runner
ENV NODE_ENV=production
ENV PORT=4000
ENV CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium

RUN apt-get update && apt-get install -y --no-install-recommends \
  chromium \
  fonts-noto-core \
  fonts-noto-ui-core \
  ca-certificates \
  openssl \
  && rm -rf /var/lib/apt/lists/* \
  && npm install -g --no-audit --no-fund prisma@6.4.1

WORKDIR /app

# Copy pruned API dependencies & compiled code
COPY --from=builder --chown=node:node /app/deployed-api ./
COPY --from=builder --chown=node:node /app/apps/api/dist ./dist
COPY --from=builder --chown=node:node /app/prisma ./prisma

# Ensure generated Prisma client engines are available in deployed node_modules
COPY --from=builder --chown=node:node /app/node_modules/.pnpm/@prisma+client* ./node_modules/.pnpm/
COPY --chown=node:node apps/api/docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
RUN chmod +x /usr/local/bin/docker-entrypoint.sh

USER node
EXPOSE 4000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 4000) + '/api/v1/health').then((r) => { if (!r.ok) process.exit(1); }).catch(() => process.exit(1))"

ENTRYPOINT ["/usr/local/bin/docker-entrypoint.sh"]
CMD ["node", "dist/src/main.js"]
