---
name: jod-task
description: "Do a task (feature, improvement, roadmap item): plan it with engineering principles and existing patterns, then build it test-first — in place on `development` for a single task, on its own branch (a lane) only when several tasks arrive together. Testing, review and merging happen in /jod-land. Run all phases, or one sub-command on its own."
---

# /jod-task

Arguments: the user's request

`/jod-task` plans and builds. It doesn't run the test suites, review, live-check or merge: `/jod-land` does all of that, once, for every finished task. A builder runs only the test it is writing. **The work mode is decided before any edits:** one task works in place; a batch of tasks gets a branch each. The full branch map, with who commits where, is in [branches.md](../jod-engineering/references/branches.md).

## Pick the mode
- **First word is a sub-command** (`plan`, `build`, `done`): run **only that phase**, using the rest as input and the conversation for context.
- **Anything else:** the whole text is the task; run every phase in order.
- **A roadmap or issue id:** its spec (from the docs or the `gh issue` the profile points to) is the starting point.
- **A plan slug** (`.claude/plans/<slug>.md` exists): resume that work from the first unticked step, with a fresh builder if it has a lane ([lanes.md](../jod-engineering/references/lanes.md) §8). A plan with `kind: fix` builds by [fix](../jod-fix/SKILL.md) §5; a plan with no `worktree:` yet (it waited for a slot) opens its lane first; a plan with no `branch` resumes in place.

| Sub-command | Phase file | What it does |
|---|---|---|
| `plan` | [phases/plan.md](phases/plan.md) | Explore, study patterns, split the work into steps, check overlap with other lanes, get the plan's OK when the profile requires it, then run all steps |
| `build` | [phases/build.md](phases/build.md) | In the lane or in place: each step test-first, on every layer, following patterns and principles; in a lane, committed on the lane branch |
| `done` | [phases/done.md](phases/done.md) | Coverage re-check, lessons, report; hands over to `/jod-land` |

## Decide the work mode, up front
Decide from the request, before any exploration or edits. Say the decision in one line.

- **One task:** work **in place on the `development` branch** in the main checkout (your primary working folder — **not** the `main` branch). No lane branch, no worktree, no builder agent, no commits: leave the finished change uncommitted for `/jod-land` to review, test, commit and push. A single task never opens a lane just because it is large or risky.
- **Several tasks given at the same time:** one **lane** per task ([lanes.md](../jod-engineering/references/lanes.md) §2: `jod/<type>/<slug>` branch + own worktree + one builder each), up to the profile's `Parallel tasks`. Each builder commits its steps on its lane branch. `/jod-land` waits for the batch and merges every lane into `development`.
- **Resuming** a plan with a `jod/*` branch keeps its lane; a plan with no branch resumes in place.

Then size each task for **plan depth**, not for branches:

| Size | When | Plan |
|---|---|---|
| **quick** | about 3 files or fewer, one code layer (docs it touches don't count), no risk surface (below), nothing the user must decide | 3-line plan (what, files, check), no question, no plan file, no impact table. |
| **standard** | everything else | full plan: impact map, steps, engineering decisions, saved plan file. |

**Risk surface means standard, always:** a schema or migration, a public contract, permissions or tenant scoping, money or stock math, auth or secrets, deleting data. **Escalate** the moment a quick task grows (a 4th file, a second layer, a risk surface appears): say so and write the standard plan. Unsure? Pick standard.

**In place needs room:** with someone else's uncommitted work in the checkout, ask before adding this task's edits, or put the task in a lane.

## Rules for the full loop
1. **Before starting,** read `.claude/jod.md` (the project profile; missing → offer `/jod-init`) and the `jod-engineering` skill (stay on the road, stop-and-ask, evidence), and sweep leftover processes ([processes.md](../jod-engineering/references/processes.md) §3). **For in-place work, be on `development`:** check `git branch --show-current`; on `main` or another branch, move uncommitted work by running `git checkout development` (your edits come along; if git refuses, ask) (if `development` doesn't exist, ask to create it from `main` and push it first). Never edit a task on `main`.
   - Each phase opens the guide it needs when it reaches it: [patterns.md](../jod-engineering/references/patterns.md) and [principles.md](../jod-engineering/references/principles.md) in plan and build, [lanes.md](../jod-engineering/references/lanes.md) and the runner guide when opening the lane. Don't load them all up front.
2. **The runner** comes from the profile's `Runner` (`orca`, `subagents` or `inline`); without one, use `orca` when `ORCA_CLI_COMMAND` is set or `orca` is on the PATH, else `subagents` when you can start subagents, else `inline`. It decides who builds and how the lane is made: [runner-orca.md](../jod-engineering/references/runner-orca.md), [runner-local.md](../jod-engineering/references/runner-local.md).
3. **Wait for the plan's OK** when [plan.md](phases/plan.md) says to (it follows the profile's "Plan approval"); don't open a lane or start building before it.
4. **Work in the mode decided above.**
   - **One task:** work in place on `development` in the main checkout — no lane branch, worktree or builder, and no commits. Leave the finished change uncommitted for `/jod-land`. All steps run back to back, without pausing for "next".
   - **A batch:** open one lane per task and start a builder for each ([lanes.md](../jod-engineering/references/lanes.md) §4–§5), up to the profile's `Parallel tasks`. With an Orca or subagent builder, the main session stays free. Each builder commits its steps back to back on its lane branch, without pausing for "next".
   - **Restart instead of grinding.** After 2 failed rounds on one problem, the builder writes a handoff into the plan and stops; resume with a fresh builder (`/jod-task build <slug>`), not a third attempt in a polluted context.
   - The drift alarm (`jod-engineering` §2) can stop any step; the build checkpoint checks it.
5. **The task ends at `done`.** Testing beyond the builder's own tests, review, live checks, merging, pushing and releases are `/jod-land`'s and `/jod-ship`'s jobs: don't do them here, and don't plan for them.
6. **Post one status line per step**, e.g. `✅ invoice-csv-export 2/4 · api endpoint · a1b2c3d · focused 6 passed`. End with the done report ([report.md](../jod-engineering/references/report.md)).

Copy this checklist and keep it updated:
```
Plan: approved / no wait needed · Work: in place on development (one task) | jod/<type>/<slug> (batch)
- [ ] 1. <step goal>: build (focused test red → green) · commit
- [ ] 2. <step goal>: build (focused test red → green) · commit
- [ ] … (as many as the plan has)
- [ ] done: coverage · lessons · report → /jod-land
Failed rounds on the current step: 0 (at 2: hand off and restart)
```

## Current state
- Branch: run `git branch --show-current`
- Uncommitted: run `git status --short | head -20 || true`
- Lanes: run `git branch --list 'jod/*' 2>/dev/null || true`
- Profile: run `test -f .claude/jod.md && echo "found" || echo "MISSING: offer /jod-init"`
- Left running by jod: run `cat ~/.jod/processes.json 2>/dev/null || echo "none"`
