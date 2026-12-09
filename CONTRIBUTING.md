# Contributing

Thanks for helping. Small, focused pull requests are easiest to review.

## Setup

See the README: stable Rust with the `wasm32-unknown-unknown` target, `clang`, Node, pnpm and
`wasm-bindgen-cli` at the version pinned in `packages/wasm/Cargo.toml`.

```sh
pnpm install
pnpm moon run :format :lint :test web:build   # what CI runs
pnpm moon run web:dev                         # run the app
```

## Before you open a pull request

- The command above passes.
- Behaviour changes have a test (`packages/*/tests`, `apps/web/src/*.test.ts`).
- Protocol or schema changes update the matching file in `docs/` and say whether older peers
  keep working.
- Keep the style of the surrounding code. Comments explain why, not what.

## Ideas and bugs

Open an issue first for anything large. Security problems go through [SECURITY.md](SECURITY.md),
not the issue tracker.

## Licence

By contributing you agree that your work is licensed under MIT OR Apache-2.0, at the choice of
the user, as described in the README.
