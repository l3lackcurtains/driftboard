# Runner: Orca

For the profile's `Runner: orca`, when jod runs inside [Orca](https://github.com/stablyai/orca) (`ORCA_CLI_COMMAND` is set or `orca` is on the PATH). Orca owns the worktrees and runs each builder as its own agent session, so a builder can use its own subagents, and the main session is woken when it finishes instead of polling.

`ORCA` below is the `orca` executable (`$ORCA_CLI_COMMAND` when set). Load Orca's own guide once per session for details: `ORCA skills get orchestration`. Its rules apply: never poll or run watch loops, never read or steer a worker through its terminal, write multi-line text to a file and pass `--spec-file`/`--body-file` (no heredocs), and if a start fails, do only what the CLI prints.

## Open a lane
```text
ORCA worktree create --name <slug> --base-branch development --branch jod/<type>/<slug> --setup run --comment "planned" --json
```
- `--setup run` runs the repo's setup script once (install, env files). Orca reads it from `orca.yaml` or the repo's settings; without one, run the profile's "Worktree setup" commands in the new worktree.
- Record the worktree path from the JSON in the plan.

## `orca.yaml`: setup, archive, shared folders
Orca reads `orca.yaml` at the repo root, from the branch a new worktree starts from (so it must be committed on `development`). `/jod:init` offers to write it; it is a repo file, so only on the user's yes, and `/jod:land` commits it.
```yaml
scripts:
  setup: |
    cp "$ORCA_ROOT_PATH/.env" .env 2>/dev/null || true
    pnpm install --frozen-lockfile --prefer-offline
  archive: |
    docker compose -p "$ORCA_WORKSPACE_NAME" down 2>/dev/null || true
worktree:
  sharedDirectories:
    - node_modules
```
- **`scripts.setup`** runs in each new worktree right after Orca creates it: copy the untracked env files the profile lists from `$ORCA_ROOT_PATH` (the main checkout), then the install. With `node_modules` shared (below), drop the install line.
- **`scripts.archive`** runs before Orca deletes a worktree, when it's removed with `--run-hooks`: stop what this project starts per worktree (a Compose project named after `$ORCA_WORKSPACE_NAME`, an emulator). jod also stops its registered processes itself before removing a lane ([processes.md](processes.md)); the archive script is the backstop.
- **`worktree.sharedDirectories`** shares gitignored folders into new worktrees instead of installing per lane: the biggest saving in CPU, disk and time. Share `node_modules` (or `.venv`, a build cache) only when the user agrees, and only while lanes don't change dependencies. A lane whose plan changes the lockfile unshares it when it opens ([lanes.md](lanes.md) §3, step 4): remove the link itself, never its target, then install fresh in the worktree.
- Orca's repo setting "Command source & orca.yaml" decides whether these scripts run, and whether local commands from Settings → Repository run as well. Don't pick "Run both" if the same commands live in both places.

## Agents in a run
Use **one agent for every worker in a run** — the one already working in the project (the builder's), unless the profile names a different `Builder agent` / `Reviewer agent`. Each worker is a fresh session, never the builder's session. Switching agents costs another signed-in session and terminal; a failed or slow start is not, by itself, a reason to try a different one. Switch only when the current agent cannot start or sign in, and say why in the report.

## Models per role
The profile's `Builder agent` and `Reviewer agent` may name a model and effort (`claude · claude-sonnet-5-5 · medium`). Pass them as `--model` and `--effort` on `worker-start`; leave both out when the profile doesn't name one (the agent's own default).

## Start the builder
Write the spec to a file in the system temp folder, then:
```text
ORCA orchestration worker-start --environment local --worktree branch:jod/<type>/<slug> --agent <agent> --task-title "build <slug>" --spec-file <file>
```
- `<agent>`: the profile's `Builder agent`, else the agent you are running as (`claude`, `codex`, …).
- Never pass `--keep-open` unless the user asks: a finished worker closes and frees its terminal and memory.
- **The spec** (self-contained; the worker knows nothing else):
  - "You are a jod builder for one lane." The worktree, the branch, and the absolute paths of the plan and of the profile (both in the main checkout).
  - "Run `/jod:task build <slug>` (a fix lane: `/jod:fix <slug> no-land`), or load that skill's build steps, with the jod engineering skill, and follow its lanes guide (`references/lanes.md`) §4–§5."
  - The rules that matter most, repeated: only this worktree; only the focused test; commit each step on the branch; never push or merge; on drift or any decision, `ask` and end your turn; finish with `worker_done` carrying the commits, the focused test results, the coverage table and anything noticed.
- Record the receipt's `dispatchId` as `builder:` in the plan (land and status use it), then **end your turn**. Orca wakes you.

## While it runs
- **Status:** the builder runs `ORCA worktree set --worktree active --comment "<status>" --json` after each step.
- **A question** (`ask`) wakes you: if the plan or the user's earlier answers settle it, `ORCA orchestration reply --id <message_id> --body-file <file>`; otherwise ask the user, then reply.
- **Steer or resume:** `ORCA orchestration send --to dispatch:<dispatch_id> --subject "<topic>" --body-file <file>`.
- **`worker_done`:** read its evidence, then finish the lane (lanes.md §5). A report from a stopped, released or replaced dispatch is stale: check `ORCA orchestration worker-show --dispatch <id>` before acting on it, and say so if you discard it. On an escalation or a lost worker, follow Orca's recovery guide; don't restart it blindly.

## Land and drop
- Release the lane's workers first (builder and reviewer: `ORCA orchestration worker-release --dispatch <id>`, the builder's id is the plan's `builder:`): a finished worker's terminal stays open until it's released, and on Windows it keeps the worktree locked.
- Remove a landed lane with `ORCA worktree rm --worktree branch:jod/<type>/<slug> --delete-branch --run-hooks --json`. `--run-hooks` runs the archive script (Orca skips it otherwise); `--delete-branch` deletes the branch only when Orca can prove it merged. For a dropped lane the user confirmed, delete the branch afterwards with `git branch -D`.
- **Refused because the worktree has changes:** the lane's own work is all committed, so these came from somewhere else (a code indexer editing `.gitignore` or adding a cache, an editor's files, a stray debug edit). Run `git -C <worktree> status --short`, list them, and confirm none is lane work that missed a commit. Discard them with `--force` only after the user's yes.
- `ORCA worktree ps --json` lists every lane with its comment; use it instead of guessing.
- **Workers only start in workspaces Orca knows.** A checkout made with plain `git worktree add` may not be one yet (`selector_not_found`): create any checkout a worker needs through `ORCA worktree create`.

## Reviewers in `/jod:land`
One worker per ready lane, started together ([land/phases/review.md](../../jod-land/phases/review.md)):
- `--agent`: the profile's `Reviewer agent`, else the run's agent — a fresh worker, never the builder's session ([Agents in a run](#agents-in-a-run)). Switch only when that agent cannot start or sign in.
- `--worktree branch:<lane>` and a read-only spec file per lane (the brief in that file, step 2).
- Start up to about 4 from one shell command, each with its own receipt and error file (Orca's `ORCA skills get orchestration --reference references/parallel-start.md`), read every receipt, then end your turn; Orca wakes you as each reviewer reports.
- Fixes go to the lane's builder: `ORCA orchestration send --to dispatch:<builder dispatch> --subject "review fixes" --body-file <file>` reopens it as a follow-up task in its worktree.
