# Branches: the map and who uses them

One integration branch, one release branch, short-lived lane branches for a batch, and one throwaway release-check branch. Nothing else is part of the flow: **any other branch or uncommitted edit, however it was made, gets reviewed and merged into `development` by `/jod-land`, so only `development` and `main` remain.**

> **"Main checkout" means your primary working folder, not the `main` git branch.** In-place task and fix work is on `development`; only `/jod-ship` touches `main`. The profile (`.claude/jod.md`) can rename the two long-lived branches; the defaults below are `development` → `main`.

## 1. The map

| Branch or checkout | Who creates it | When | What is committed on it | Who removes it |
|---|---|---|---|---|
| `development` | `/jod-init`, from `main`, only after a yes, if it doesn't exist | once per repo; the integration branch | in-place work (committed by `/jod-land`), small ship fixes, and lane merges | long-lived; never deleted |
| `main` | the repo already has it | release branch | only the `development` → `main` merge made by `/jod-ship`, and a hotfix merge made by `/jod-hotfix` | long-lived; never deleted |
| `jod/hotfix/<slug>` | `/jod-hotfix`, from `main` | one at a time, for something already broken in production | the smallest fix, test first | `/jod-hotfix`, once merged into `main` and `development` |
| no branch (in place) | nobody | a **single** task or fix | **nothing**: edits stay uncommitted on `development` | nothing to remove; `/jod-land` commits the files |
| `jod/<type>/<slug>` | `/jod-task` or `/jod-fix` | a **batch** — several tasks given together — one branch and worktree per task, up to `Parallel tasks` | each plan step, committed by that lane's builder | `/jod-land` merges it into `development`, then deletes the branch and worktree |
| `jod/ship-read/<short sha>` | `/jod-ship` under Orca | at release, pointing at the pinned `S=$(git log -1 --format=%H development)` | none: read-only checkout for the release review and deploy audit | `/jod-ship` §3b, or `/jod-land`'s leftover sweep if a ship was interrupted |
| detached `<tmp>/jod-ship-read-<sha>` and `<tmp>/jod-ship-<sha>` | `/jod-ship` without Orca | same release, as detached worktrees (no branch) | none: only build output | `/jod-ship` after the checks / gate |

`<type>` is the commit style: `feat`, `fix`, `refactor`, `perf`, `docs`, `chore`. Example: `jod/feat/invoice-csv-export`. Lane details are in [lanes.md](lanes.md).

## 2. Which command touches what, step by step

| Command and step | Branch behavior | Commits? |
|---|---|---|
| `/jod-init` | Creates `development` from `main` only if it is missing, and only after you say yes; records branch names in the profile | No (land commits the profile) |
| `/jod-task` / `/jod-fix` — decide work mode | **One task:** stay on `development` in the main checkout (check `git branch --show-current`; if on `main`, stash → `git checkout development` → pop). **Several tasks:** open one `jod/<type>/<slug>` branch per task from `development`, each in its own worktree | No |
| `/jod-task` / `/jod-fix` — plan | Plan file in the main checkout; a batch lane gets `branch` and `worktree` fields, in-place work gets neither | No |
| `/jod-task` / `/jod-fix` — build | In place: edit files on `development`, leave them uncommitted. In a lane: edit only in that worktree and commit each step on the lane branch | Lane steps only; never push or merge them |
| `/jod-land` — start | Must be on `development`; waits for the batch's builders; collects all uncommitted work (every worktree), unreviewed direct commits, direct commits on `main` and every other branch | Merges direct `main` commits into `development`; commits other worktrees' edits on their branch |
| `/jod-land` — in-place work | Reviews, tests and live-checks every uncommitted file on `development`, whoever made it, plus unpushed direct commits | Yes, in logical groups on `development` |
| `/jod-land` — lane loop, per lane | In the lane worktree: `git merge development` to catch up, then in the main checkout `git merge --no-ff <branch>` into `development` | The merge commit on `development`; then plan `status: landed`, branch and worktree deleted |
| `/jod-land` — push | Pushes `development`; never touches `main` | No new commits |
| `/jod-land` — leftovers | Deletes every merged branch (any name) with its worktree and its merged copy on origin, plus stale `jod/ship-read/*`; an unmerged branch survives only as a land exception, and is dropped only on your answer | No |
| `/jod-ship` — checks | Creates the throwaway `jod/ship-read/<sha>` branch (Orca) or a detached read-only worktree; reviewers change nothing | No |
| `/jod-ship` — findings | A small fix is committed on `development`; anything bigger goes through `/jod-fix` and `/jod-land` | Yes, only small fixes, on `development` |
| `/jod-ship` — gate | Runs in a detached clean checkout of `development`, not on a branch | No |
| `/jod-ship` — release | `git checkout main` → `git pull --ff-only origin main` → `git merge --no-ff development` → `git push origin main` → `git checkout development` | The release merge on `main` |
| `/jod-hotfix` | From `main`: `git checkout -b jod/hotfix/<slug>`; fix, review, gate and production check there; after a yes, `git merge --no-ff` into `main` and push; then `git merge main` into `development` and push; delete the branch | The fix on the hotfix branch; the merge on `main`; the merge on `development` |
| `/jod-status` | Read-only view of `jod/*` branches, plans and worktrees; `drop <slug>` deletes a lane branch after a yes | No |
| `/jod-cleanup` | Removes on `development`, then runs `/jod-land` itself | Through land, one per kind |

## 3. Hard rules

- **Never open a PR.** Anywhere, for anything.
- **Delete a branch once it is merged.** Lanes after `/jod-land`, hotfix branches after `/jod-hotfix`; nothing stays behind.
- **Never commit on `main`.** Only `/jod-ship` (merging `development`) and `/jod-hotfix` (merging its own branch, after a yes and a green gate) merge into it, and it never force-pushes or opens a PR.
- **Never merge a lane into `main`.** Lanes merge into `development` only. A lane may catch up by merging `development` *into itself*.
- **Never push a lane branch**, and never switch the main checkout to one: lane work happens in its own worktree.
- **In-place work is on `development`, never `main`.**
- **Branches are for batches.** A single task or fix does not get a lane just because it is large or risky; size decides plan depth only.
- **No leftovers.** After land, only `development` and `main` remain, apart from named exceptions (blocked and kept by you, unrelated history such as `gh-pages`, or a profile keep). Ship deletes its throwaway branch at the end of a run. Unmerged work is never deleted without an explicit 'drop' answer.
- The main checkout belongs to the user. `/jod-task` and `/jod-fix` never change its branch; only `/jod-land` and `/jod-ship` check out `development`/`main`, with a clean tree.

## 4. Read the current state

```
git branch --show-current              # which branch this checkout is on
git branch --list 'jod/*' -v           # open lane branches (and what they point at)
git worktree list                      # lane and release checkouts
git log --oneline main..development    # commits waiting to ship
/jod-status                            # all of the above, plus plan status, builders and leftovers
```

If a branch has no plan, `/jod-status` reports a `jod/*` one as an orphan and `/jod-land` writes it a plan and lands it. A `jod/ship-read/*` branch left behind means a `/jod-ship` run was interrupted before its §3b cleanup; land's leftover sweep confirms no worktree uses it, then `git branch -D` it.

## 5. Git commands

Basic commands only, the ones in the [git guide](https://rogerdudler.github.io/git-guide/): `status`, `add`, `commit`, `log`, `diff`, `branch` (`-d`), `checkout` (`-b` for a new branch), `merge`, `pull`, `push`. Plain forms: no `--force`, no `rebase`, no history rewriting, no `stash`.

Reach for another command only when no basic one does the job, and keep it to this list:
- `git worktree`: a batch lane, and ship's clean checkout, need their own folder.
- `git reset --keep`: taking a failed merge back out.
- `git bisect`: finding the commit that broke something, when `git log` and `git diff` don't.
- `git branch -D`: deleting a throwaway `jod/ship-read/*` branch, or a branch the user said to drop.
- `git rev-parse --git-common-dir`: the per-repo lock shared by worktrees.
- `git revert -m 1 <merge>`: undoing a pushed merge on `main`, never `reset` or a force-push.
- `git blame`: read-only, to see who last changed a line.

Anything else: ask first.
