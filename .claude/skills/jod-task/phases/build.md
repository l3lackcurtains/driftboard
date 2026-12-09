# Phase: build

Goal: the approved plan (or the current step) implemented on every layer, tests first.

**Where:** a single task builds **in place on `development`**, in the main checkout (not on `main`): no lane branch, worktree or builder, and the change stays uncommitted for `/jod-land`. A task in a batch builds in its lane's worktree, by that lane's builder, under [lanes.md](../../jod-engineering/references/lanes.md) §5 (only that worktree, only the focused test, a commit per step, never push or merge).

**A step the plan gives to a specialist agent:** brief it with this phase's rules ([agents.md](../../jod-engineering/references/agents.md) §3), then take its work back through the checkpoint (step 8) as if you'd written it. Steps 1–7 below are what the brief asks of it.

1. **Pin, then test** (timing per the profile's "Tests"; test-first is the default). If you'll change code that has no tests, first write characterization tests: call it, assert whatever it returns today (even if it's odd), name each test after what the code does, and see them pass. They stay green through the change, except for the behaviour the plan changes on purpose. Surprising results get raised, not "fixed". Then write the tests for the new behaviour, in the location and style the profile and the sibling tests use, and see them fail for the right reason, not with a setup error. While building, run only the test files you're working on (the focused command, [verify.md](../../jod-engineering/references/verify.md)).
2. **Implement every row of the impact map, in the profile's layer order.** A surface you discover that the map doesn't have is drift: stop and ask, or add it to the plan.
   - Rebuild shared and generated code (shared packages, codegen) as soon as its source changes, before compiling the code that uses it.
   - If existing data needs it, add a migration or backfill script.
3. **Follow the plan's "Patterns to follow"** ([patterns.md](../../jod-engineering/references/patterns.md)).
   - Open the model file next to the one you're writing and match its folder, naming, structure, UI pieces, classes, states and permission handling.
   - Grep before creating anything: reuse what exists. When something would now be duplicated, extract it and update the old callers.
   - No plan (`/jod-task build` alone)? Do the pattern study first.
   - A convention set by this change (mode `new`/`growing`): add its line to the profile's Conventions now, so the next file follows it. In a lane, propose the line in the report instead; the main session adds it to the main checkout's profile.
4. **Build it right** ([principles.md](../../jod-engineering/references/principles.md)). Implement the plan's Engineering decisions now, not "later":
   - thin entry points
   - tenant-scoped queries
   - indexes for new filters
   - capped pagination
   - slow work async, with retries
   - transactions and idempotent writes/jobs
   - timeouts on outbound calls
   - clear errors
   - no secrets in logs

   Test the failure, permission and duplicate paths, not only the happy path.
5. **Stay on the road** (`jod-engineering` §2).
   - Touch only the planned files.
   - Tidying goes in as its own step before the behaviour change, never mixed in.
   - No new dependencies, patterns or abstractions that the plan didn't justify.
6. **Edit safely, and with the edit tool.**
   - Read before writing; never write over a file you haven't read.
   - Change existing files with the edit tool (Edit), not with python, sed or heredoc scripts in the shell. The edit tool keeps the file's line endings (CRLF included), and edits are auto-approved in modes where a shell script still asks; a scripted edit took ~18 s each in real sessions against ~3 s, and hundreds of them added up to over an hour. Several edits to one file are several Edit calls.
   - Respect the profile's "Hands-off" list.
7. **Make the new tests pass** with the focused command. That's the only test run here: no related tests, suites, typecheck, lint or builds; `/jod-land` runs them once, for the whole lane.
8. **Checkpoint.** Run `git diff --stat` and `git status --short`, and compare them with the plan's scope fence using the drift alarm list (`jod-engineering` §2). Then read the diff of every test file the step touched, not just the stat, against the `Gamed tests` checks in [review.md](../../jod-engineering/references/review.md): a deleted case, a loosened assertion, `.skip`/`.only`, or a mock of the code under test fires the alarm. If any item fires, stop and ask. Otherwise, in a lane, commit the step on the lane branch (staging its files explicitly, in the repo's commit style) and tick it in the plan; in place, leave it uncommitted.
9. **One status line** ([report.md](../../jod-engineering/references/report.md)), e.g. `✅ 2/4 api · 4 files, inside the fence · modelled on orders-export.ts · focused 6 passed · a1b2c3d`: what was built per layer, which layers were skipped and why, and which existing files the new code is modelled on.
