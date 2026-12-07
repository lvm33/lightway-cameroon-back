# syntax=docker/dockerfile:1
# Passerelle d'API : point d'entrée unique des clients, routage vers les services via Consul.
# Contexte de construction : racine du monorepo.
#   docker build -f apps/api-gateway/Dockerfile -t lightway/api-gateway .

ARG NODE_VERSION=24

# --- Dépendances d'exécution (sans outils de développement) ---
FROM node:${NODE_VERSION}-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --omit=dev

# --- Compilation du seul service api-gateway (et des bibliothèques partagées) ---
FROM node:${NODE_VERSION}-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci
COPY nest-cli.json tsconfig.json tsconfig.build.json ./
COPY libs ./libs
COPY apps/api-gateway ./apps/api-gateway
RUN npx nest build api-gateway

# --- Image d'exécution ---
FROM node:${NODE_VERSION}-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=3000
COPY package.json ./
COPY --from=deps /app/node_modules ./node_modules
COPY --from=build /app/dist/apps/api-gateway ./dist
# Utilisateur sans privilèges ; le code reste en lecture seule.
USER node
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=3s --start-period=30s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:' + process.env.PORT + '/health/live').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"]
CMD ["node", "dist/main.js"]
