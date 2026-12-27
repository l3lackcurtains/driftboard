#!/usr/bin/env bash
# Vercel's Node build image has no Rust toolchain. apps/web/src/worker.ts
# imports ./pkg/driftboard_wasm.js, which is generated (git-ignored) from
# packages/wasm by cargo + wasm-bindgen — see packages/wasm/moon.yml.
set -euo pipefail

command -v clang >/dev/null 2>&1 || yum install -y clang clang-devel 2>/dev/null || true

curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y \
  --profile minimal --default-toolchain stable --target wasm32-unknown-unknown
# rustup's env file location depends on $CARGO_HOME, which Vercel's build
# image may already point at /rust instead of the usual ~/.cargo.
for f in "$HOME/.cargo/env" "${CARGO_HOME:-/rust}/env"; do
  [ -f "$f" ] && . "$f"
done
export PATH="${CARGO_HOME:-/rust}/bin:$HOME/.cargo/bin:$PATH"
# Must equal the installed `wasm-bindgen` CLI version pinned in packages/wasm/Cargo.toml.
cargo install wasm-bindgen-cli --version 0.2.130 --locked

cd ../..
cargo build -p driftboard-wasm --target wasm32-unknown-unknown --release
wasm-bindgen --target web --out-dir apps/web/src/pkg \
  target/wasm32-unknown-unknown/release/driftboard_wasm.wasm

cd apps/web
pnpm run build
