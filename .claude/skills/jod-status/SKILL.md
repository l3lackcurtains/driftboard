---
name: jod-status
description: "Show every jod lane and what it's waiting for: each task or fix branch with its step, builder and worktree, lanes ready to land, blocked lanes and their questions, overlapping lanes, leftovers (orphan branches, worktrees, plans), processes jod left running and who holds this repo's heavy-run lock. Read-only, except `drop <slug>` (remove a lane) and `stop` (stop leftover processes), each after a yes."
---

# /jod-status

Options: from the request (nothing = report only; `drop <slug>` = remove that lane; `stop` = stop leftover processes)

A look at the lanes ([lanes.md](../jod-engineering/references/lanes.md), full branch map in [branches.md](../jod-engineering/references/branches.md)) and the machine ([processes.md](../jod-engineering/references/processes.md)). It runs no tests, builds or agents, and changes nothing without a yes.

## Context
- Branch: run `git branch --show-current`
- Uncommitted: run `git status --short | head -20 || true`
- Lane branches: run `git branch --list 'jod/*' -v 2>/dev/null || true`
- Worktrees: run `git worktree list 2>/dev/null || true`
- Plans: run `ls .claude/plans 2>/dev/null || echo "none"`
- Left running by jod: run `cat ~/.jod/processes.json 2>/dev/null || echo "none"`
- Heavy-run lock (this repo): run `cat "$(git rev-parse --git-common-dir)/jod/heavy.lock/owner" 2>/dev/null || echo "free"`

## 1. Gather
- **Plans:** read the header of every `.claude/plans/*.md` (`kind`, `branch`, `status`, `worktree`, `fence`) and its step checklist (ticked / total), its open question if `blocked`.
- **Branches:** for each `jod/*` branch, the commits ahead of `development` (`git log --oneline development..<branch>`) and the last commit's age.
- **Builders:** with the Orca runner, `orca worktree ps --json` (each lane's comment) and `orca orchestration worker-list --environment local --json` (is the builder `live`, `exited`, or gone); with subagents, the background agents you can see; inline, none.
- **Processes:** for each entry in `~/.jod/processes.json`, run its `check` once: still running or gone.
- **Lock:** this repo's heavy-run lock's owner and age; other repos have their own.

## 2. Find what needs attention
- **Ready to land:** `status: built`.
- **Blocked:** `status: blocked`, with its question and options (answer it, and the builder resumes: `/jod-task build <slug>`).
- **Stalled:** `status: building`, but the builder is gone or exited without reporting, or no commit in a long time. Suggest resuming it with a fresh builder.
- **Waiting:** `status: planned` (a batch lane waiting for a free slot under `Parallel tasks`; `/jod-land` opens it and lands it in the same run).
- **Overlaps:** open lanes whose fences overlap: they'll conflict at land.
- **Orphans:** a `jod/*` branch with no plan, a plan whose branch is gone, a worktree under `.claude/worktrees/` (or an Orca workspace) with no plan, a landed plan still on disk.
- **Leftovers on the machine:** processes still running from finished commands; this repo's heavy-run lock older than about an hour (stale).
- **In place:** uncommitted work in the main checkout (a single task or fix), waiting for `/jod-land` to review and commit it.

## 3. `drop <slug>`
1. Show what goes: the branch, its commits not on `development` (they'll be lost), the worktree and its uncommitted changes, the plan.
2. Ask. Only on a yes: stop anything registered for its worktree ([processes.md](../jod-engineering/references/processes.md) §2), stop its builder if one is live (Orca: `orca orchestration worker-stop --dispatch <id>`, the id from `worker-list`), remove the worktree and branch the runner's way (`git branch -D`: the user confirmed), delete the plan.

## 4. `stop`
List the processes from §1 that are still running and aren't from a command running now, with how each stops. Ask, then stop the ones the user picks, confirm each is gone, and remove its entry. A stale heavy-run lock in this repo is removed the same way.

## Report
Lead with one line: how many lanes, how many ready to land, how many need the user. Then:
- **Lanes:** a table of lane · kind · status · steps (ticked/total) · commits ahead · builder (live / exited / none) · status comment.
- **Needs you:** blocked questions, stalled builders, overlaps, orphans, each with the command that resolves it.
- **Machine:** processes left running (or `0 left running`), this repo's lock (free / held by … since …).
- **Next:** the one command that moves things most: `/jod-land` when lanes are ready, else the blocked question to answer, else `/jod-task build <slug>` for a stalled lane.
