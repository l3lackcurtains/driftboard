# Jod profile: driftboard

<!-- Read by every Jod skill. Keep it short, specific and true. -->

## How we work
- Mode: `growing`. 8 commits in 1 day, but design docs, tests and consistent patterns already exist.
- Plan approval: `fast path for small changes`.
- Tests: `test-first where it pays` (protocol, sync, parsing, bridge logic, bug fixes).
- Runner: `subagents` (falls back to inline). Orca is installed but each worktree would need its own Rust `target/` and wasm build.
- Builder agent: `claude` · model `default` · effort `default`.
- Reviewer agent: `same as builder` · model `default` · effort `high`.

## Stack
- `packages/core`: Rust, Automerge board document and sync. Tests: cargo (proptest).
- `packages/net`: Rust, iroh sync protocol, presence (gossip), limits. Tests: cargo.
- `packages/wasm`: Rust to wasm32, browser bindings, output goes to `apps/web/src/pkg`.
- `apps/node`: Rust, native always-on peer (CLI). Tests: cargo.
- `apps/web`: React 18 + Excalidraw, Vite 8, TypeScript, Dexie. Tests: vitest. Peer runs in a Web Worker.
- `apps/desktop`: Tauri 2 shell around the web build. Own cargo workspace (`apps/desktop/src-tauri`).

Conventions docs: `README.md`, `CONTRIBUTING.md`, `docs/` (architecture, data-model, sync-protocol, security, decisions, distribution). Package manager: pnpm 9 only; every task runs through moon (`pnpm moon run …`).

## Layers / surfaces (in build order)
1. `packages/core` (document, schema). Docs: `docs/data-model.md`.
2. `packages/net` (protocol, session, presence, limits). Docs: `docs/sync-protocol.md`, `docs/security.md`.
3. `packages/wasm`, then `pnpm moon run wasm:build` regenerates `apps/web/src/pkg`. Never hand-edit it.
4. `apps/web`: `bridge.ts` (editor to document), `worker.ts` (peer), `files.ts` + `blob.ts` (images), `App.tsx`, `Boards.tsx`, `Network.tsx`.
5. `apps/node` (CLI peer), `apps/desktop` (shell), `compose*.yaml`, Dockerfiles, `flatpak/`.
6. Docs: `docs/`, `README.md`, `CHANGELOG.md` (add an entry for user-visible changes).

## Verify commands
| Package | Typecheck (fast) | Focused test | Related tests | Full tests | Notes |
|---|---|---|---|---|---|
| core / net / node | `cargo check -p <crate>` | `cargo test -p <crate> <name>` | `cargo test -p <crate>` | `cargo test --workspace -- --test-threads=10` (~1 min; core proptests ~20 s, node e2e ~15 s) | lint: `pnpm moon run <crate>:lint` (clippy -D warnings); `cargo fmt --all` before the format task |
| wasm | `cargo check -p driftboard-wasm --target wasm32-unknown-unknown` | none | none | none (built, not tested) | lint via `pnpm moon run wasm:lint`; cold build ~1 min, cached by moon |
| web | `pnpm moon run web:typecheck` | `pnpm --dir apps/web exec vitest run src/<file>.test.ts` | `pnpm --dir apps/web exec vitest related --run <files>` | `pnpm --dir apps/web exec vitest run --maxWorkers=50%` (~2 s) | no eslint; keep style of surrounding code |
| desktop | `cargo check --manifest-path apps/desktop/src-tauri/Cargo.toml` | none | none | none | clippy `-D warnings` is a CI job; first compile ~6 min |

Full gate (`/jod-ship`):
```
pnpm install --frozen-lockfile
cargo fmt --all
pnpm moon run :format :lint :test web:typecheck web:build
cargo clippy --manifest-path apps/desktop/src-tauri/Cargo.toml --locked -- -D warnings
```
No e2e suite yet (needs a relay; see docs/roadmap.md).

## Branches and release
- Work on `development`; side branches merge into it. Only `/jod-ship` merges it into `main` (local `--no-ff`, no PRs).
- Pushing `main` deploys: `no`. Releases are tag-driven: `git tag vX.Y.Z` triggers `.github/workflows/release.yml` (images + draft desktop installers). Confirm before tagging: `yes`.

## Production
- Runtime: `Docker Compose`. Definition: `compose.yaml` (services `web`, `node`).
- Start command: `docker compose up -d --build web` (add `node` to also start the always-on peer).
- Health: `GET /healthz` on web, container port 8080. Smoke: open `/`, a board is created, status shows "Only you".
- Production env: no env file; build args `VITE_RELAY`, `VITE_BLOSSOM`, `VITE_SHARE_URL`; node env `DRIFTBOARD_RELAY`.
- Migrations: none. The document format has no version field yet.
- Cluster access: `none`. Docker Hub is not reachable from the dev machine, so image builds are unverified locally.
- Commit style: short imperative sentence, no prefix, body for the why (`Add images on Blossom, …`).
- Never stage: `.env*`, `target/`, `node_modules/`, `apps/web/src/pkg/`, `apps/web/public/fonts/`, `apps/desktop/src-tauri/gen/`, `.moon/cache`, `.tokensave/`, `.claude/worktrees/`, `.claude/plans/`, and never any board link or ticket (they hold the secret key).

## Local environment
- Dev servers: `the agent may start and must stop them`. Web: `pnpm moon run web:dev` (port 5173; use `vite --port 5199 --bypass-lock` if a stale one holds the lock). Node: `cargo run -p driftboard-node -- --data <dir> serve`.
- Database: none (boards live in IndexedDB and `board.am`).
- Manual check: open two tabs on the same board link in a browser; the first load after a dependency change takes ~40 s (Vite re-optimises). Images need a Blossom server: set `VITE_BLOSSOM` to a local stand-in.
- Feedback tools: browser console, vite and node stdout. Peers reach each other through n0's public relays.

## Parallel sessions
- Worktree setup (new lane): `pnpm install --frozen-lockfile --prefer-offline`; the wasm build is regenerated by moon. No env files.
- Parallel tasks: `2` (heavy runs go one at a time per repo).
- Shared between sessions: ports 5173/5199, the cargo target dir, the moon cache. Never run two dev servers or two full builds at once.

## Agents
- `apps/web` UI and state: react-specialist.
- Review of `packages/net`, `apps/web/src/blob.ts`, handshake, tickets, crypto: security-auditor.
- Dockerfiles, compose, nginx: docker-expert. CI and release workflows: devops-engineer.
- Don't use: Explore agents for code research (use tokensave tools instead).

## Architecture to keep
- Sync is Automerge over iroh streams; cursors over gossip; both end-to-end keyed by the board key (`docs/decisions.md`).
- The document holds shapes and small `file:<id>` records only; image bytes live on Blossom servers, encrypted.
- Nested values (points, size) are one opaque register; text fields are Automerge Text.
- The browser peer runs in a Web Worker through wasm; the UI never talks to the network directly except for Blossom.
- The web app must not assume its own origin (the desktop shell serves it from another one).
- Changing any of the above, or adding a wasm/bundle dependency, is your decision.

## High-risk areas
- `packages/net/src/*` (authentication, key proofs, ticket parsing, presence encryption, rate limits).
- `apps/web/src/blob.ts`, `files.ts` (image encryption, upload auth, remote record validation).
- `packages/core/src/board.rs` (merge behaviour; untrusted bytes).
- Anything that prints or stores a board link, ticket or key.

## Conventions
- Rust: edition 2024, errors with `thiserror`, no panics on peer input; every parser of untrusted input has a property test.
- Web: pure logic in small modules with injected dependencies and vitest tests next to the source (`*.test.ts`); writes that do not come from the editor use `bridge.extra`.
- Protocol or schema changes update the matching file in `docs/` and `CHANGELOG.md`.

## Reference implementations
- Protocol/session code: `packages/net/src/session.rs`.
- Property tests for untrusted input: `packages/core/tests/garbage.rs`, `packages/net/src/frame.rs` (tests module).
- Web logic with injected dependencies: `apps/web/src/files.ts` + `files.test.ts`.
- Editor/document bridge: `apps/web/src/bridge.ts` + `bridge.test.ts`.
- Dialog component: `apps/web/src/Boards.tsx`.

## Cleanup
- Cadence: `every 2 weeks`. Last: `never`.
- Keep (looks unused, isn't): `apps/web/src/pkg` (generated), `spike/` is the user's local scratch (git-ignored).

## Hands-off
- `apps/web/src/pkg/`: generated by `pnpm moon run wasm:build`.
- `Cargo.lock`, `pnpm-lock.yaml`, `apps/desktop/src-tauri/Cargo.lock`: changed only by the package tools.
- `LICENSE-APACHE`: verbatim licence text. `apps/desktop/src-tauri/icons/*`: generated by `pnpm exec tauri icon` from `source.png`.

## Gotchas
- `wasm-bindgen-cli` must match the version in `packages/wasm/Cargo.toml` (0.2.130).
- `Board::new` must keep a byte-identical initial change on every replica, or independently created boards stop merging.
- Moon forbids application-to-application dependencies; `desktop` uses layer `unknown` for that reason.
- The browser tool detaches a background tab on screenshots; do screenshots as their own call.
- A host board's ticket only becomes shareable once its relay connects (`ready` is sent twice).
- Docker Hub timeouts on this machine; do not conclude a Dockerfile is broken from them.
- Security-header/CSP edits: diff the new header string against the previous one line-by-line; a rewrite can silently drop an allowance (`c30b1ff` dropped `esm.sh` from `font-src`, breaking Excalidraw's CJK font fallback).
