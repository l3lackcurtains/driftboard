# Lanes

A **lane** is one task or fix on its own branch, in its own worktree, built by one builder. Lanes are for **several tasks given together**. A single task works in place on `development` in the main checkout (the user's working folder, not the `main` branch), with no lane, however large it is.

## 1. Names
| Thing | Name |
|---|---|
| Branch | `jod/<type>/<slug>`; type from the commit style (`feat`, `fix`, `refactor`, `perf`, `docs`, `chore`), slug 2–5 words: `jod/feat/invoice-csv-export` |
| Worktree | wherever Orca puts it, otherwise `.claude/worktrees/<slug>` (kept out of git) |
| Plan | `.claude/plans/<slug>.md` in the **main checkout**, never in the worktree. Builders get its absolute path |

## 2. The plan file
```markdown
---
kind: task | fix
path: standard | risky
status: planned | building | blocked | built | landed
fence: [apps/api/src/invoices/**, apps/web/src/invoices/invoices-table.tsx]
branch: jod/feat/invoice-csv-export      # lanes only, like the rest
base: development
worktree: <absolute path, once it exists>
builder: <Orca dispatch id, subagent id, or inline>
tip: <set by /jod:land before it catches the lane up>
---
```
- `fence`: the files this work may change. Steps are a checklist, ticked as they are done.
- In-place work has no `branch`, `base`, `worktree`, `builder` or `tip`.
- `/jod:land` deletes the file once the work has landed. A lane with a quick plan saves one too, as `path: quick`.

## 3. Open a lane
1. **Overlap:** compare the fence with every open plan. Overlapping code will conflict: ask whether to wait for that lane or fold this task into it. A shared README or index file is fine.
2. **Limit:** with `Parallel tasks` lanes (default 2) already `building`, save this one as `planned`; it opens when a slot frees.
3. **Create** the branch and worktree from `development` with the runner ([runner-orca.md](runner-orca.md) or [runner-local.md](runner-local.md)), and run the worktree setup once.
4. **Shared dependencies:** if `node_modules` or `.venv` is a link to the main checkout and this plan changes dependencies, remove the link itself, never its target (POSIX `rm node_modules`, no `-r`, no slash; PowerShell `(Get-Item node_modules).Delete()`), then install fresh.
5. Write `worktree:` and `status: building`, then start the builder.

The **runner** is the profile's `Runner`; without one, `orca` if it's available, else `subagents`, else `inline`.

## 4. Build in a lane
The builder follows [build.md](../../jod-task/phases/build.md) (a fix: [fix](../../jod-fix/SKILL.md) §5), plus:
- **Only this worktree,** apart from its own plan file. The profile is read from the main checkout.
- **Never install through a linked dependency folder.** An unplanned dependency is drift.
- **Only the focused test.** Everything else runs when it lands.
- **Commit each step** on the lane branch, staging by name. Leave files other tools changed alone. Never push, never merge.
- **A decision is needed:** set `status: blocked`, write the question with two options and a recommendation into the plan, and ask the main session. Only the main session talks to the user.
- **Two failed rounds:** write what was tried and learned into the plan, set `blocked`, stop.
- Start no long-running process.

## 5. Finish a lane
Coverage recorded, `status: built`, then report to the main session: commits, focused tests, coverage, assumptions, "Noticed, not done". The worktree stays until the lane lands. A slot is free now: open the oldest `planned` lane.

## 6. Resume or drop
- **Resume** (`/jod:task build <slug>` or `/jod:fix <slug>`): a fresh builder from the first unticked step. A `planned` lane opens first; a plan with no branch resumes in place.
- **Drop:** remove the worktree, branch and plan, after a yes: unlanded commits are lost.
