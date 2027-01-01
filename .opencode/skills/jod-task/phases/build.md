# Phase: build

Goal: the plan built on every layer, tests first.

**Where:** one task in place on `development`, uncommitted. A lane in its own worktree, one commit per step ([lanes.md](../../jod-engineering/references/lanes.md) §4). A step for a specialist agent: brief it with these rules ([agents.md](../../jod-engineering/references/agents.md) §3), and put its work through step 7 like your own.

1. **Test first** (or as the profile's "Tests" says). Code without tests that you'll change gets a test of what it does today, which stays green. Then write the new behaviour's tests beside their siblings and see them fail for the right reason. Run only those files.
2. **Implement every row of the impact map,** in the profile's layer order. Rebuild shared and generated code as soon as its source changes. Old data needs it: add a migration or backfill. A surface the map doesn't have is drift.
3. **Follow the patterns** ([patterns.md](../../jod-engineering/references/patterns.md)): open the model file next to yours and match it. Grep before creating anything. About to duplicate something: extract it and update the old callers.
4. **Build it right** ([principles.md](../../jod-engineering/references/principles.md)): do the plan's Engineering decisions now, not later, and test the failure, permission and duplicate paths too.
5. **Edit with the edit tool,** not with shell scripts: it is faster and keeps line endings. Read a file before changing it. Respect "Hands-off".
6. **Make the tests pass** with the focused command. Nothing else runs here; landing runs the rest once.
7. **Checkpoint.** Compare `git diff --stat` and `git status --short` with the scope fence, using the drift alarm (`jod-engineering` §2), and read the diff of every test file you touched for gamed tests ([review.md](../../jod-engineering/references/review.md) §3). Anything fires: stop and ask. Did the task grow into a higher path ([SKILL.md](../SKILL.md) §1)? Say so and move up. Otherwise tick the step, and in a lane commit it, staging by name.
8. **One status line:** `✅ 2/4 api · 4 files, inside the fence · modelled on orders-export.ts · focused 6 passed`.

Never edit the profile; a convention this change sets goes in the report.
