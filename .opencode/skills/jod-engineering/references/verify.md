# Verify

Commands come from the profile. Without one, use what CI runs.

## Sizes
Use the smallest run that proves the claim:
- **focused:** one test file or name, while writing code.
- **related:** the tests around the changed files, once before a merge: `jest --findRelatedTests <files>`, `vitest related <files> --run`, the matching `pytest` files, the touched `go` packages or `cargo -p` crate.
- **full:** every suite of the touched packages, once per land, in the gate.

A command that passed stays proof until a file it covers changes. Typecheck once per change, not per edit: one-shot and incremental (`tsc --noEmit --incremental`, `tsc -b`), never a watcher. Lint only changed files, without auto-fix, and fix only errors on lines you changed.

On failure, fix the cause, not the test.

## Gate
Full suites and production builds run in the **gate folder**, a separate checkout of the exact commit. The main checkout is never built in: that would overwrite what a running dev app is serving. `jod.sh` (in this skill's `scripts/`) does the fixed steps:

```
jod.sh open development "/jod:land"                     # lock + clean checkout; prints the folder
jod.sh install -- <the profile's frozen install>        # skipped when no lockfile or manifest changed
jod.sh run tests:api  api,packages/shared -- <command>  # runs it, or prints REUSED
jod.sh run build:web  web,packages/shared -- <command>
jod.sh close                                            # always, pass or fail
```
- **`<covers>`** lists the package and every repo package it uses. Unsure: `.` (everything). Root files always count. Use the same name, covers and command each time, or a pass can't be reused.
- **One check at a time.** Run long ones in the background with a generous timeout. Don't stop at the first failure.
- **"busy"** (exit 3): another session holds the lock. Do other work, try once more, then ask whether to wait. Never poll, and never `close` a lock you didn't take.
- **Order:** generated and shared code, typecheck, suites, builds, e2e if the project has it. A build command includes any codegen it needs.
- **Isolated:** free ports, never the dev app's; throwaway databases, never the dev one; only the env files the tests need, copied from the profile's worktree setup.
- **Who runs what:** land, the touched packages and those that use them; ship, every package, mostly reused; hotfix, everything with `run --fresh`.
- The folder stays between runs so the install is skipped. `jod.sh remove` frees the space.
- No `sh` (rare on Windows: use Git Bash): make a detached worktree outside the repo, and run the same commands there.

## Production check
Prove the built release starts and answers. Local, from the gate folder, **without Docker**, never against production.

**No Docker holds even when the profile says otherwise.** Profiles written before 2.2 carry lines like `docker compose -p jod-ship-check up --build` or `start: docker compose up`: ignore that command, start the built output instead (step 3), and suggest `/jod:init refresh` in the report. Never build an image or start the app's own containers; each release would leave its images behind. Databases and caches the project already runs in Docker are fine to use.
1. **Config:** the production env example with dummy secrets and local services. Every env var the code reads is in it, and a missing required one stops startup with a clear error.
2. **Migrations,** if the release has any: on a throwaway database on a local server that already runs, twice.
3. **Start the built output** on a free port with the profile's start command (when production or the profile uses a container: the command its image runs, from the Dockerfile's `CMD`/`ENTRYPOINT`; a static site: a local file server), registered first ([processes.md](processes.md)). Then: health, one real request per changed area, no errors in the first 30 seconds of logs, a clean stop on SIGTERM (not checkable on Windows). Serverless or static: the framework's local preview, if it has one.
4. **Read the deploy files** this release changed, without running them: entry file and port match the build, copied files exist in git, env names are in the example, images are pinned, health checks hit real endpoints.

The container image is always reported as "not built here".

## Reporting
- Exact counts: `api: tsc ok, 1078 passed`. A reused pass says from which commit.
- Never claim a pass you didn't see or the gate didn't record. Say what wasn't run.
- Flaky test: re-run it alone, then fix it.
