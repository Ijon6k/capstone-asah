# Multi-stage Containerfile for Express API with Bun
# Build from repository root:
#   docker build -f services/api/Dockerfile -t codeva-api:latest .
FROM docker.io/oven/bun:alpine AS builder

WORKDIR /app

COPY services/api/package.json services/api/bun.lock* ./
RUN bun install --frozen-lockfile || bun install

COPY services/api/tsconfig.json ./
COPY services/api/src/ ./src/

FROM docker.io/oven/bun:alpine AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=4000

COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/src ./src
COPY models/ /app/models/

EXPOSE 4000

CMD ["bun", "run", "src/app.ts"]
