# syntax=docker/dockerfile:1

FROM node:22-alpine AS builder
WORKDIR /app

COPY package.json package-lock.json tsconfig.json ./
RUN npm ci --ignore-scripts

COPY src ./src
COPY scripts/gen-meta.ts ./scripts/gen-meta.ts
RUN npx tsx scripts/gen-meta.ts && npx tsc

FROM node:22-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production

COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/dist ./dist
COPY data/coins.json data/languages.json ./data/
COPY data/animequotes ./data/animequotes/
COPY locales ./locales
COPY changelog.json ./changelog.json

RUN mkdir -p /app/data/db /app/data/cache && chown -R node:node /app

USER node

CMD ["node", "--max-old-space-size=64", "--max-semi-space-size=2", "dist/index.js"]
