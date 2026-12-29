FROM node:24-bookworm-slim AS build
WORKDIR /crm
COPY package*.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN npm ci --no-audit --no-fund
COPY apps apps
RUN npm run build

FROM build AS production
RUN npm prune --omit=dev --no-audit --no-fund

FROM node:24-bookworm-slim AS api
WORKDIR /crm
COPY --from=production /crm/node_modules node_modules
COPY --from=production /crm/apps/api/dist apps/api/dist
COPY package.json ./
COPY docker/start.cjs docker/start.cjs
USER node
CMD ["node","docker/start.cjs"]

FROM nginx:alpine AS web
COPY apps/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /crm/apps/web/dist /usr/share/nginx/html
