FROM node:22-alpine AS base

# 1. Install dependencies only when needed
FROM base AS deps
# Install python/make/g++ for native builds like better-sqlite3
RUN apk add --no-cache libc6-compat python3 make g++
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

# 2. Rebuild the source code only when needed
FROM base AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# Warning: better-sqlite3 must be available correctly. Next defaults to copying native files into standalone.
RUN npm run build

# 3. Production image, copy all the files and run next
FROM base AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV DB_PATH=/app/data/pea.db

RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 nextjs

# Create a data directory for the SQLite database
RUN mkdir -p /app/data && chown nextjs:nodejs /app/data

# Copie de la base de données initiale poussée sur Git vers le volume
# On la récupère depuis le contexte (builder)
COPY --from=builder --chown=nextjs:nodejs /app/pea.db /app/data/pea.db

COPY --from=builder /app/public ./public

# Automatically leverage output traces to reduce image size
# https://nextjs.org/docs/advanced-features/output-file-tracing
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

# Optional: You can copy your SQLite db initially if you want it bundled in the image, but volumes are better.
# We expect the DB volume to be mounted to /app/data

USER nextjs

EXPOSE 3000
ENV PORT=3000
ENV HOSTNAME="0.0.0.0"

CMD ["node", "server.js"]
