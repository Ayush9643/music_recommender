FROM node:20-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm ci --omit=dev

# ── Builder ──────────────────────────────────────────────────────
FROM node:20-alpine AS builder
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm ci
COPY . .
RUN npm run build

# ── Runner ───────────────────────────────────────────────────────
# FIX D2: Frontend Dockerfile now produces a proper production build
# and runs it with `next start`. The old single-stage image ran
# `npm run dev` (webpack dev server), which:
#   - Includes devDependencies in the final image
#   - Recompiles on every request (no static output)
#   - Exposes source maps and detailed error traces
FROM node:20-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1

# Copy only what next start needs
# Note: no /app/public — this project has no static public/ directory
COPY --from=builder /app/.next        ./.next
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package.json ./package.json

EXPOSE 3000

# next start serves the pre-built app — no recompilation at runtime
CMD ["npx", "next", "start", "-p", "3000"]
