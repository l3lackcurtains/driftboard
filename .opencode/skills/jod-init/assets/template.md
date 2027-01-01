# Jod profile: <project name>
<!-- Written by /jod:init and nothing else. Under 100 lines, only what's necessary: specific and true; link to docs instead of copying them. Don't append to it (only /jod:ship may extend "Not checked locally", after a yes). -->
## How we work
- Mode: `<established | growing | new>`. <one line why>
- Plan approval: `<always | fast path for small changes | multi-step work only>`.
- Landing: `<auto: risky work waits for a yes | always ask>`.
- Auto task: `<on: a plain request for a code change starts /jod:task, which asks before landing | off>`.
- Tests: `<test-first where it pays | tests after, same change | logic and bugs only>`.
- Runner: `<orca | subagents | inline>`. Parallel tasks: `<2>`.
## Stack
<one line per app/package: path, framework, language, test runner>
Package manager: `<pnpm 9, only>`. Conventions docs: <CLAUDE.md, docs/…>.
## Surfaces (in build order)
<!-- Every change walks this list; say which don't apply and why. -->
1. <shared package, API, codegen, web, SDK/CLI, docs: one line each, with paths>
## Verify commands
| Package | Typecheck (one-shot, incremental) | Focused test (one file) | Full tests (capped at half the cores) |
|---|---|---|---|
| <api> | <tsc --noEmit --incremental> | <cmd path/to/file.spec.ts> | <cmd --maxWorkers=50%> |
Full gate (run in a separate folder): `<install --frozen-lockfile>` · `<build shared/codegen>` · `<typecheck all>` · `<test all>` · `<build all>` · `<e2e, and what it needs>`
## Branches and release
- Work on `<development>`; only `/jod:ship` (and `/jod:hotfix`) merge into `<main>`. No PRs.
- Pushing `main` deploys: `<yes, via CI → host / no, manual>`. Confirm timing first: `<yes/no>`.
## Production
- Runtime: `<direct process | Docker Compose | Kubernetes | serverless/static>`; definition: `<file>`; start the build directly, no Docker: `<node dist/main.js>`.
- Health and smoke: `<GET /health on :3000; one key request per app>`. Env example: `<.env.production.example>`. Migrations: `<how and when>`.
- Live (only if pushing `main` deploys): `<https://app.example.com/health>`; deploy status: `<command, e.g. gh run list --branch main>`.
- Not checked locally: `<none>`.
## Local environment
- Dev servers: `<the user runs them; never start them | may start: commands, ports>`.
- Database: `<local | SHARED or PRODUCTION: reads only>`.
- Worktree setup (each new lane): copy `<.env files>`; install `<command>`.
## Rules
- High-risk (reviewed line by line): `<auth, billing, money, personal data: paths>`.
- Hands-off (never edit by hand): `<vendored UI path; generated path + regenerate command>`.
- Commit style: `<feat(scope): …>`. Never stage: `<.env*, generated files, worktrees>`.
