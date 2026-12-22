# syntax=docker/dockerfile:1
# Mínima FM website (Astro in server mode). Built from minimafm-api's docker-compose.yml;
# dgonmej-ui is installed from npm.

FROM node:24-alpine AS build
# Public address of the website: Astro uses it at build time (canonical links and social networks)
ARG SITE=http://localhost:8080
ENV SITE=$SITE
WORKDIR /src/minimafm
COPY package.json package-lock.json ./
RUN npm install --no-audit --no-fund
COPY . .
RUN npm run build && npm prune --omit=dev

FROM node:24-alpine
ENV NODE_ENV=production HOST=0.0.0.0 PORT=4321
WORKDIR /app
COPY --from=build /src/minimafm/node_modules node_modules
COPY --from=build /src/minimafm/dist dist
COPY package.json ./
USER node
EXPOSE 4321
CMD ["node", "dist/server/entry.mjs"]
