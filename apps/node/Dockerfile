FROM rust:1-slim-bookworm AS build
WORKDIR /src
RUN apt-get update && apt-get install -y --no-install-recommends gcc libc6-dev
COPY Cargo.toml Cargo.lock ./
COPY apps/node apps/node
COPY packages packages
RUN cargo build --release --locked -p driftboard-node

FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates \
  && rm -rf /var/lib/apt/lists/* && useradd -r -u 10001 driftboard && mkdir /data && chown driftboard /data
COPY --from=build /src/target/release/driftboard-node /usr/local/bin/driftboard-node
USER driftboard
ENV DRIFTBOARD_DATA=/data
VOLUME /data
ENTRYPOINT ["driftboard-node"]
CMD ["serve"]
