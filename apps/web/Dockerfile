# Build context is the repository root: docker build -f apps/web/Dockerfile .
FROM rust:1-bookworm AS wasm
WORKDIR /src
RUN apt-get update && apt-get install -y --no-install-recommends clang \
  && rm -rf /var/lib/apt/lists/* \
  && rustup target add wasm32-unknown-unknown \
  && cargo install wasm-bindgen-cli --version 0.2.130 --locked
COPY Cargo.toml Cargo.lock ./
COPY apps/node apps/node
COPY packages packages
RUN cargo build -p driftboard-wasm --target wasm32-unknown-unknown --release --locked \
  && wasm-bindgen --target web --out-dir /pkg \
     target/wasm32-unknown-unknown/release/driftboard_wasm.wasm

FROM node:22-bookworm-slim AS web
RUN corepack enable
WORKDIR /src
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/web/package.json apps/web/
COPY apps/desktop/package.json apps/desktop/
RUN pnpm install --frozen-lockfile --filter driftboard-web...
COPY apps/web apps/web
COPY --from=wasm /pkg apps/web/src/pkg
# Optional self-hosted relay, baked into the bundle.
ARG VITE_RELAY=""
ENV VITE_RELAY=$VITE_RELAY
# Comma-separated Blossom servers; empty uses the public defaults in apps/web/src/servers.ts.
ARG VITE_BLOSSOM=""
ENV VITE_BLOSSOM=$VITE_BLOSSOM
WORKDIR /src/apps/web
RUN pnpm exec vite build

FROM nginxinc/nginx-unprivileged:1-alpine
COPY apps/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY apps/web/security-headers.conf /etc/nginx/snippets/security-headers.conf
COPY --from=web /src/apps/web/dist /usr/share/nginx/html
EXPOSE 8080
HEALTHCHECK CMD wget -qO- http://127.0.0.1:8080/healthz || exit 1
