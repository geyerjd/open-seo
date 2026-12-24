# Keep the legacy self-host image small while retaining the CA trust store that
# workerd needs for outbound HTTPS.
FROM node:22@sha256:9e8b1147e80ab337b0f2f41bfac690fea276ca07260da6131096cee403152d63 AS certificates

FROM node:22-bookworm-slim@sha256:c88745c2d38bc82ba20d2bdfdb18423b1d2b8968dbcfc6dbae140044ed14b31e

ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH

WORKDIR /app

RUN corepack enable \
    && corepack prepare pnpm@10.30.1 --activate

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY patches ./patches
RUN pnpm install --frozen-lockfile

COPY --from=certificates /etc/ssl/certs/ca-certificates.crt /etc/ssl/certs/ca-certificates.crt
COPY . .

# The boot path invokes project binaries directly. Remove package managers,
# download caches, and lint-only binaries so the runtime contains only the
# application dependency surface.
RUN rm -rf \
      /usr/local/lib/node_modules/npm \
      /usr/local/lib/node_modules/corepack \
      /opt/yarn* \
      /root/.cache/node/corepack \
      /pnpm \
      /pnpm/store \
      node_modules/.pnpm/oxlint@* \
      node_modules/.pnpm/oxlint-tsgolint@* \
      node_modules/.pnpm/@oxlint+* \
      node_modules/.pnpm/@oxlint-tsgolint+* \
    && rm -f \
      /usr/local/bin/corepack \
      /usr/local/bin/npm \
      /usr/local/bin/npx \
      /usr/local/bin/pnpm \
      /usr/local/bin/pnpx \
      /usr/local/bin/yarn \
      /usr/local/bin/yarnpkg

# The runtime invokes Vite directly after package managers are removed, so it
# cannot inherit .npmrc's node-options through pnpm.
ENV NODE_OPTIONS=--max-old-space-size=4096

EXPOSE 3001

# The app's boot-time build reads this to show the notice pointing to the
# standalone image (deploy/standalone/), which replaces this one.
ENV VITE_OPENSEO_LEGACY_DOCKER=true

# Readiness probe against the unauthenticated setup/health endpoint. The long
# start period covers migrations plus the boot-time vite build (skipped when
# the previous start's build is still valid; see deploy/docker/docker-entrypoint.sh).
HEALTHCHECK --interval=30s --timeout=10s --start-period=300s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3001)+'/api/health').then(function(r){process.exit(r.ok?0:1)}).catch(function(){process.exit(1)})"

# Startup (preflight, migrations, conditional build, serve) lives in
# deploy/docker/docker-entrypoint.sh. The repo .npmrc raises the V8 heap ceiling
# (node-options) so the ~7400-module SSR build doesn't OOM under Node's ~2GB
# default.
CMD ["sh", "deploy/docker/docker-entrypoint.sh"]
