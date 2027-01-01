# Runner: local (subagents or inline)

For `Runner: subagents` (the tool can start subagents) and `Runner: inline` (it can't: the main session does everything itself). Both use plain git worktrees. This is also the fallback whenever Orca isn't available.

## Open a lane
In the main checkout:
```bash
git pull && git worktree add -b jod/<type>/<slug> .claude/worktrees/<slug> development
```
- Then run the profile's "Worktree setup" in the new worktree: copy the env files it lists, run the install once (offline from the shared cache when the package manager supports it). No setup listed: copy `.env*` files that aren't in git, and run the frozen install.
- Make sure `.claude/worktrees/` is in `.gitignore`; if not, say so and suggest adding it (don't edit `.gitignore` uninvited).
- Record the worktree's absolute path in the plan.

## Start the builder
- **Subagents:** start one subagent per lane, in the background, with the spec below, and keep working with the user. Never two builders in one worktree. The subagent's prompt is self-contained: the worktree's absolute path, the branch, the absolute paths of the plan and the profile (both in the main checkout); "follow the jod task skill's build phase (a fix lane: the jod fix skill's §5) and the jod engineering skill's lanes guide (`references/lanes.md`) §4–§5 for every step"; the rules repeated (only this worktree, absolute paths for every file; only the focused test; commit each step on the branch; never push or merge). When it needs a decision, it stops and returns `BLOCKED: <question, two options, a recommendation>`; when done, it returns the commits, the focused test results, the coverage table and anything noticed.
- **Models:** with subagents, the profile's `Builder agent` and `Reviewer agent` may name a model; pass it when starting the subagent (the tool's subagent model option), otherwise inherit the session's.
- **Inline:** build the lane yourself, step by step, in the worktree (absolute paths; run commands with the worktree as the working directory). One lane at a time: a second task waits as `planned` until this one is built, unless the user opens another session for it.

## While it runs
- **Status:** a status line in chat after each step (`✅ invoice-csv-export 2/4 · built, committed a1b2c3d`).
- **BLOCKED:** ask the user, write the answer into the plan, then resume the lane with a builder that reads it (continue the same subagent if the tool allows it, otherwise a fresh one on `/jod:task build <slug>`).

## Land and drop
- Remove a landed or dropped lane **from the main checkout** (a shell still inside the worktree locks it on Windows): first stop anything registered for its worktree ([processes.md](processes.md); a running server holds file locks on Windows), then `git worktree remove .claude/worktrees/<slug>`, then `git branch -d jod/<type>/<slug>` (`-D` only for a drop the user confirmed).
- **Refused because the worktree has changes:** the lane's own work is all committed, so they came from elsewhere (a code indexer, an editor, a stray debug edit). List them (`git -C <worktree> status --short`), confirm none is lane work that missed a commit, and use `--force` only after the user's yes.
- `git worktree list` and `git branch --list 'jod/*'` show the lanes.

## Reviewers in `/jod:land`
- **Subagents:** a fresh read-only subagent per lane, never the one that built it, all started in the background together, briefed per [land/phases/review.md](../../jod-land/phases/review.md) step 2.
- **Inline:** review it yourself, reading the diff cold.
