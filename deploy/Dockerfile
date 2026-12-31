# One image for the five apps; compose starts each with its own command. Build from the repo root.
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/shop/package.json apps/shop/
COPY apps/owner/package.json apps/owner/
COPY apps/admin/package.json apps/admin/
COPY apps/pazar/package.json apps/pazar/
COPY packages/shared/package.json packages/shared/
RUN npm ci --no-audit --no-fund
COPY . .
# Addresses inside the server's private network; Next.js fixes them at build time.
ENV API_URL=http://bulut-api:4400 OWNER_URL=http://bulut-owner:4402 ADMIN_URL=http://bulut-admin:4403 PAZAR_URL=http://bulut-pazar:4404 NEXT_TELEMETRY_DISABLED=1
ARG BULUT_PREVIEW=1
ENV BULUT_PREVIEW=$BULUT_PREVIEW
RUN node scripts/run.mjs build && rm -rf apps/*/.next/cache apps/*/.next/dev && npm prune --omit=dev --no-audit --no-fund

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 API_URL=http://bulut-api:4400 OWNER_URL=http://bulut-owner:4402 ADMIN_URL=http://bulut-admin:4403 PAZAR_URL=http://bulut-pazar:4404
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/packages ./packages
COPY --from=build --chown=node:node /app/apps ./apps
RUN mkdir /storage && chown node:node /storage
USER node
