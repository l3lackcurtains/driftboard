# Jod profile: driftboard
<!-- Written by /jod:init and nothing else. Under 100 lines, only what's necessary: specific and true; link to docs instead of copying them. Don't append to it. -->
## How we work
- Mode: `growing`. 30 commits in ~1 week, but design docs, tests and consistent patterns exist.
- Plan approval: `fast path for small changes`.
- Tests: `test-first where it pays` (protocol, sync, parsing, bridge logic, bug fixes).
- Runner: `subagents`. Parallel tasks: `2`. (Orca lanes would each need their own Rust `target/` and wasm build.)
## Stack
- `packages/core`: Rust, Automerge board document. Tests: cargo (proptest).
- `packages/net`: Rust, iroh sync protocol, presence, limits. Tests: cargo.
- `packages/wasm`: Rust to wasm32, browser bindings; output `apps/web/src/pkg`.
- `apps/node`: Rust, always-on native peer (CLI). Tests: cargo.
- `apps/web`: React 18 + Excalidraw, Vite, TypeScript, Dexie. Tests: vitest. Peer runs in a Web Worker.
- `apps/desktop`: Tauri 2 shell around the web build; own cargo workspace (`apps/desktop/src-tauri`).
Package manager: `pnpm 9, only`; tasks run through moon (`pnpm moon run …`). Conventions docs: `README.md`, `CONTRIBUTING.md`, `docs/` (data-model, sync-protocol, security, decisions).
## Surfaces (in build order)
<!-- Every change walks this list; say which don't apply and why. -->
1. `packages/core` (document, schema). Docs: `docs/data-model.md`.
2. `packages/net` (protocol, session, presence). Docs: `docs/sync-protocol.md`, `docs/security.md`.
3. `packages/wasm`; `pnpm moon run wasm:build` regenerates `apps/web/src/pkg`.
4. `apps/web`: `bridge.ts`, `worker.ts`, `files.ts`, `blob.ts`, `App.tsx`, `Boards.tsx`, `Network.tsx`.
5. `apps/node`, `apps/desktop`, `compose.yaml`, Dockerfiles, `flatpak/`.
6. Docs: `docs/`, `README.md`, `CHANGELOG.md` (entry for user-visible changes).
## Verify commands
| Package | Typecheck (one-shot, incremental) | Focused test (one file) | Full tests (capped at half the cores) |
|---|---|---|---|
| core / net / node | `cargo check -p <crate>` | `cargo test -p <crate> <name>` | `cargo test --workspace -- --test-threads=10` (~1 min) |
| wasm | `cargo check -p driftboard-wasm --target wasm32-unknown-unknown` | none | none (built, not tested) |
| web | `pnpm moon run web:typecheck` | `pnpm --dir apps/web exec vitest run src/<file>.test.ts` | `pnpm --dir apps/web exec vitest run --maxWorkers=50%` (~2 s) |
| desktop | `cargo check --manifest-path apps/desktop/src-tauri/Cargo.toml` | none | none (clippy `-D warnings` in CI; first compile ~6 min) |
Full gate (`/jod:ship`): `pnpm install --frozen-lockfile` · `cargo fmt --all` · `pnpm moon run :format :lint :test web:typecheck web:build` · `cargo clippy --manifest-path apps/desktop/src-tauri/Cargo.toml --locked -- -D warnings` · no e2e suite yet.
## Branches and release
- Work on `development`; only `/jod:ship` (and `/jod:hotfix`) merge into `main`. No PRs.
- Pushing `main` deploys: `no`. Releases are tag-driven (`vX.Y.Z` triggers `.github/workflows/release.yml`). Confirm timing first: `yes`.
## Production
- Runtime: `Docker Compose`; definition: `compose.yaml` (services `web`, `node`); start: `docker compose up -d --build web`.
- Health and smoke: `GET /healthz` on web (container port 8080); open `/`, a board is created, status shows "Only you". Env example: none (build args `VITE_RELAY`, `VITE_BLOSSOM`, `VITE_SHARE_URL`; node env `DRIFTBOARD_RELAY`). Migrations: none.
## Local environment
- Dev servers: `the agent may start and must stop them`. Web: `pnpm moon run web:dev` (port 5173; `vite --port 5199 --bypass-lock` if a stale one holds the lock). Node: `cargo run -p driftboard-node -- --data <dir> serve`.
- Database: `local` (boards live in IndexedDB and `board.am`).
- Worktree setup (each new lane): copy no env files; install `pnpm install --frozen-lockfile --prefer-offline` (wasm is rebuilt by moon).
## Rules
- High-risk (reviewed line by line): `packages/net/src/*`, `apps/web/src/blob.ts`, `apps/web/src/files.ts`, `packages/core/src/board.rs`, anything that prints or stores a board link, ticket or key.
- Hands-off (never edit by hand): `apps/web/src/pkg/` (`pnpm moon run wasm:build`), lockfiles (`Cargo.lock`, `pnpm-lock.yaml`), `apps/desktop/src-tauri/icons/*` (`pnpm exec tauri icon`), `LICENSE-APACHE`.
- Commit style: short imperative sentence, no prefix, body for the why. Never stage: `.env*`, `target/`, `node_modules/`, `apps/web/src/pkg/`, `.moon/cache`, `.tokensave/`, `.claude/worktrees/`, `.claude/plans/`, any board link or ticket (holds the secret key).
- Keep: sync is Automerge over iroh, end-to-end keyed by board key (`docs/decisions.md`); the web app must not assume its own origin; new wasm/bundle dependencies are the user's decision. `Board::new` must stay byte-identical across replicas.
