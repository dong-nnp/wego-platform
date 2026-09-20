# ─── Stage 1: Build ─────────────────────────────────────────────────────────
FROM node:22-alpine AS builder

WORKDIR /app

# Copy root workspace config
COPY package.json package-lock.json ./

# Copy api workspace
COPY api/ api/

# Tạo stub cho web + mobile (npm workspaces cần chúng tồn tại)
RUN mkdir -p web mobile && \
    echo '{"name":"web","version":"0.1.0","private":true}' > web/package.json && \
    echo '{"name":"mobile","version":"0.1.0","private":true}' > mobile/package.json

# Install dependencies (cả root + api workspace)
RUN npm ci --workspace=api --include-workspace-root --ignore-scripts

# Generate Prisma Client
RUN npx prisma generate --schema=api/prisma/schema.prisma

# Build NestJS
RUN npm run build -w api

# ─── Stage 2: Production ────────────────────────────────────────────────────
FROM node:22-alpine AS production

WORKDIR /app

# Copy root workspace config
COPY package.json package-lock.json ./

# Copy api workspace package.json + prisma schema
COPY api/package.json api/package.json
COPY api/prisma/ api/prisma/

# Stub workspaces
RUN mkdir -p web mobile && \
    echo '{"name":"web","version":"0.1.0","private":true}' > web/package.json && \
    echo '{"name":"mobile","version":"0.1.0","private":true}' > mobile/package.json

# Install production deps only
RUN npm ci --workspace=api --include-workspace-root --omit=dev --ignore-scripts

# Generate Prisma Client (production)
RUN npx prisma generate --schema=api/prisma/schema.prisma

# Copy built files from builder
COPY --from=builder /app/api/dist api/dist

# Run migrations on startup, then start server
ENV NODE_ENV=production
ENV PORT=10000
EXPOSE 10000

CMD ["sh", "-c", "npx prisma migrate deploy --schema=api/prisma/schema.prisma && node api/dist/main.js"]
