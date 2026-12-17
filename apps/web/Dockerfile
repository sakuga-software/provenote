# syntax=docker/dockerfile:1
# The web app, served as static files on port 8080. Build from the repository root:
#   docker build -f apps/web/Dockerfile -t provenote-web .
ARG NODE_IMAGE=node:22-alpine
ARG NGINX_IMAGE=nginxinc/nginx-unprivileged:alpine

FROM --platform=$BUILDPLATFORM ${NODE_IMAGE} AS build
RUN corepack enable
WORKDIR /repo
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/web/package.json apps/web/
COPY packages/core/package.json packages/core/
RUN pnpm install --frozen-lockfile --filter "@provenote/web..."
COPY apps/web apps/web
COPY packages/core packages/core
RUN pnpm --filter @provenote/web build

FROM ${NGINX_IMAGE}
# The upstream image has old Alpine packages (SEC-50).
# Remove these three lines when upstream publishes a newer image.
USER root
RUN apk upgrade --no-cache
USER 101
LABEL org.opencontainers.image.title="provenote web" \
  org.opencontainers.image.source="https://github.com/sakuga-software/provenote" \
  org.opencontainers.image.licenses="MIT"
COPY apps/web/nginx/default.conf /etc/nginx/conf.d/default.conf
COPY apps/web/nginx/security-headers.conf /etc/nginx/snippets/security-headers.conf
COPY --from=build /repo/apps/web/dist /usr/share/nginx/html
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/healthz || exit 1
