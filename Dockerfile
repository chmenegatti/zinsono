# Zinsono — imagem única: build do frontend + server Fastify servindo estáticos
FROM node:22-alpine

RUN corepack enable
WORKDIR /app

# Manifests primeiro pra aproveitar cache de camada do Docker
COPY pnpm-workspace.yaml package.json pnpm-lock.yaml ./
COPY packages/shared/package.json packages/shared/
COPY apps/server/package.json apps/server/
COPY apps/web/package.json apps/web/
RUN pnpm install --frozen-lockfile

# Código-fonte
COPY . .

# Build do frontend (gera apps/web/dist, servido pelo server)
RUN pnpm -C apps/web build

ENV NODE_ENV=production \
    PORT=3456 \
    HOST=0.0.0.0

EXPOSE 3456
CMD ["pnpm", "-C", "apps/server", "start"]
