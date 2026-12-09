# Lanes

**"Main checkout" in these guides means your primary working folder, not the `main` git branch.** A single task or fix works in it on `development`; only `/jod-ship` touches `main`. For the whole branch map, including the release-check branch and who commits where, see [branches.md](branches.md).

A **lane** is one task or fix on its own branch, in its own worktree, built by one builder. Lanes exist for a **batch of tasks or fixes given together**: they move at once without touching each other or the user's checkout. A single task or fix works **in place on `development`**, in the main checkout, with no lane branch, worktree or builder. `/jod-land` reviews, tests and commits in-place work and merges every lane into `development`. Nothing else commits.

## Contents
1. Names
2. When work gets a lane
3. The plan file
4. Open a lane
5. Build in a lane
6. Talk to the user from a lane
7. Finish a lane
8. Resume, drop, limits

## 1. Names
| Thing | Name | Example |
|---|---|---|
| Branch | `jod/<type>/<slug>`, `<type>` from the commit style: `feat`, `fix`, `refactor`, `perf`, `docs`, `chore` | `jod/feat/invoice-csv-export` |
| Slug | 2–5 lowercase words, hyphenated, unique among open lanes | `invoice-csv-export` |
| Worktree | Orca: wherever Orca puts it. Otherwise `.claude/worktrees/<slug>` in the main checkout (keep `.claude/worktrees/` out of git) | |
| Plan file | `.claude/plans/<slug>.md` in the **main checkout**, never in the worktree (`.claude/plans/` is not in git, so a worktree wouldn't have it). Builders get its absolute path. | |
| Commits | the repo's commit style, one per plan step | `feat(invoices): export endpoint with permission` |

## 2. When work gets a lane
`/jod-task` and `/jod-fix` **decide before any edits**, from the request:
- **One task or fix:** work **in place on the `development` branch** in the main checkout (never `main`), uncommitted: no lane branch, no worktree, no builder, no commits. `/jod-land` reviews, tests and commits it. Size (quick or standard) changes plan depth, not the branch decision.
- **Several tasks or fixes given at the same time:** one lane per task, `jod/<type>/<slug>` with its own worktree and builder, started together up to the profile's `Parallel tasks`. `/jod-land` waits for the batch, then merges every lane into `development`.
- **Resuming** a plan with a `jod/*` branch keeps its lane; a plan with no branch resumes in place.
- **Only one in-place change at a time:** with uncommitted work already in the checkout that isn't this task's, ask before adding to it, or give the task a lane.

## 3. The plan file
The plan from [plan.md](../../jod-task/phases/plan.md) (or the fix plan), with a header the other commands read:
```markdown
---
kind: task | fix
branch: jod/feat/invoice-csv-export
base: development
worktree: <absolute path, once it exists>
status: planned | building | blocked | built | landed
fence: [apps/api/src/invoices/**, apps/web/src/invoices/invoices-table.tsx]
builder: <who builds it: an Orca dispatch id, a subagent's id, or inline>
tip: <set by /jod-land before it catches the lane up>
---
```
- **In-place work** saves `kind`, `status` and `fence` only: no `branch`, `worktree`, `builder` or `tip`. `/jod-land` reviews against the fence and commits the uncommitted files.
- `fence` is the plan's scope fence as path globs: the files this work may change.
- `status` moves: `planned` → `building` (work started) → `built` (all steps done; in a lane, committed) or `blocked` (waiting on the user). `/jod-land` sets `landed` and then deletes the file.
- Steps are a checklist; the builder ticks each one as it lands (in a lane, when its commit lands), and appends handoff notes.

## 4. Open a lane
1. **Overlap check.** Read every other plan in `.claude/plans/` whose status is `planned`, `building`, `blocked` or `built`. If any `fence` overlaps this plan's, merging them later will conflict. Ask with two options and a recommendation: wait until that lane lands, or fold this task into it. Overlap only on a shared doc or barrel file (`index.ts`, the README) is fine; say so and go on.
2. **Limit.** Count lanes with status `building`. At the profile's `Parallel tasks` (default 2) or more, save this plan as `planned` and say it starts when one finishes, unless the user says go now.
3. **Create the branch and worktree from `development`** with the profile's runner ([runner-orca.md](runner-orca.md) or [runner-local.md](runner-local.md)). The worktree's setup (install, env files) runs once, there.
4. **Shared dependencies:** if the worktree's `node_modules` (or `.venv`) is shared from the main checkout (Orca `worktree.sharedDirectories`) and this plan changes a manifest or lockfile, unshare it before building: remove the link itself, never what it points to (POSIX `rm node_modules`, no `-r`, no trailing slash; PowerShell `(Get-Item node_modules).Delete()`; cmd `rmdir node_modules`), then install fresh in the worktree.
5. Write `worktree:` and `status: building` into the plan, then start the builder (§5).

## 5. Build in a lane
These rules are for a **batch lane**. A single task works in place instead: follow [build.md](../../jod-task/phases/build.md) on `development` in the main checkout, with no commits and no worktree — `/jod-land` picks up the uncommitted change.

A lane's builder is an Orca worker, a subagent or the main session itself, per the runner. Whichever it is, it follows [build.md](../../jod-task/phases/build.md) for each step, with these lane rules:
- **Work only in the lane's worktree.** Never edit the main checkout or another lane, with one exception: the lane's own plan file in the main checkout's `.claude/plans/` (tick steps, handoff notes, `status`, coverage). Read the profile from the main checkout too (its absolute path is in the builder's brief): a profile that isn't committed yet isn't in the worktree. A profile change the work suggests goes in the report, for the main session to make.
- **Never install into a shared folder.** A `node_modules` (or `.venv`) that is a link (`test -L`) belongs to the main checkout and every other lane: no `install`, `add` or `remove` through it. A dependency change the plan didn't foresee is drift (stop and ask); one it did is handled when the lane opens (§4, step 4).
- **Run only the test you're writing** (the focused command): see it fail for the right reason, then pass. No related tests, full suites, typecheck, lint, builds or live checks: those run once, in `/jod-land`, one lane at a time. A fix lane builds by [fix](../../jod-fix/SKILL.md) §5: the regression test failing first, the fix, the revert check.
- **Commit each step** on the lane branch when its focused tests pass, in the repo's commit style, staging only the step's files, by name. Other tools may change files in a new worktree (a code indexer editing `.gitignore`, editor files): leave them alone, never commit them, and mention them in the report. Never push the lane branch, never merge, never touch `development` or `main`.
- **Checkpoint after each step:** the step's diff (`git diff --stat HEAD~1`) against the plan's fence and the drift alarm (`jod-engineering` §2). Anything fires: stop and ask (§6).
- **Status:** update the lane's status line after each step (Orca: the worktree comment; otherwise the status line in chat), e.g. `step 2/4 built`, `waiting: drift question`, `ready to land`.
- **Two failed rounds** on one problem: append a handoff note to the plan (what was tried, what each attempt showed, the best hypothesis), set `status: blocked`, and stop. A fresh builder resumes from the note.
- **Processes:** a builder starts no long-running process ([processes.md](processes.md)).

## 6. Talk to the user from a lane
Only the main session talks to the user. A builder that needs a decision (drift, a plan that doesn't fit, a stop-and-ask) sets `status: blocked`, writes the question into the plan with two options and a recommendation, and asks the main session the runner's way. The main session asks the user, writes the answer into the plan, and resumes the builder.

## 7. Finish a lane
When every step is committed:
1. **Coverage:** re-run the impact map's searches in the worktree ([impact.md](impact.md) §5) and record each row as done, n/a or left (why) in the plan.
2. Set `status: built`, the status line to `ready to land`.
3. Report back (the runner's way): the commits, each focused test with its result, the coverage table, assumptions, and "Noticed, not done".
4. The main session posts the done report ([report.md](report.md) → `/jod-task` done) ending in `Next: /jod-land`.

The worktree stays until `/jod-land` removes it; the builder doesn't keep any process or session open for it.

For **in-place work**, only step 2 applies (`status: built`); the change stays uncommitted in the main checkout and there is no lane to close or slot to free. `/jod-land` commits it.

A lane slot is now free: if any plan is `planned` (it waited at the limit), the main session opens the oldest one (§4, steps 3–5) and says so.

## 8. Resume, drop, limits
- **Resume:** `/jod-task build <slug>` (or `/jod-fix <slug>`) starts a fresh builder on the lane from the first unticked step. A `planned` plan has no worktree yet: resuming it opens the lane first (§4, steps 3–5).
- **Drop:** to abandon a lane, remove its worktree and branch the runner's way and delete its plan. Ask first: unlanded commits are lost.
- **The main checkout stays the user's.** A single task works in it on `development` without switching branches; lanes are only for batches, and `/jod-task` and `/jod-fix` never switch the main checkout's branch to a lane. Only `/jod-land` and `/jod-ship` switch `development`/`main`, with a clean tree.
