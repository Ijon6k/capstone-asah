# Multi-stage Containerfile for Express API with Bun
FROM docker.io/oven/bun:alpine AS builder

WORKDIR /app

COPY package.json bun.lock* ./
RUN bun install

COPY tsconfig.json ./
COPY src/ ./src/

FROM docker.io/oven/bun:alpine AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=4000

COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/src ./src

EXPOSE 4000

CMD ["bun", "run", "src/app.ts"]
