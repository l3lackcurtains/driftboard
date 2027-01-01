# Branches

Work goes to `development`; releases go to `main`. Everything else is short-lived. "Main checkout" means the user's working folder, not the `main` branch. The profile can rename both branches.

## 1. The map
| Branch or folder | Made by | Holds | Ends |
|---|---|---|---|
| `development` | `/jod:init`, after a yes | everything landed, and ship's fixes | never |
| `main` | the repo | release merges, hotfix merges, a rollback revert | never |
| no branch (in place) | | one task or fix, uncommitted | committed when it lands |
| `jod/<type>/<slug>` | `/jod:task`, `/jod:fix`, for several tasks together | one commit per step, by its builder | merged and deleted when it lands |
| `jod/hotfix/<slug>` | `/jod:hotfix`, from `main` | the smallest fix | deleted once in `main` and `development` |
| `~/.jod/gate/<repo>` (a folder, no branch) | the gate | installed dependencies and builds | kept between runs; `jod.sh remove` deletes it |

| Command | Commits to `development` | Touches `main` |
|---|---|---|
| `/jod:task`, `/jod:fix` | only through landing | no |
| `/jod:land`, `/jod:cleanup` | yes, and pushes it | no |
| `/jod:ship` | its fixes | merges `development` into it |
| `/jod:hotfix` | merges `main` back into it | merges the hotfix, after a yes |
| `/jod:status` | no | no |

## 2. Rules
- **No PRs,** anywhere.
- **Never commit on `main`** (a rollback revert is the one exception), never force-push.
- **Lanes merge into `development` only,** are never pushed, and never checked out in the main checkout.
- **Delete a branch once it's merged.** Unmerged work is deleted only on an explicit 'drop'.
- Only land, ship and hotfix switch the main checkout's branch, with a clean tree.

## 3. Git commands
Basic ones: `status`, `add`, `commit`, `log`, `diff`, `branch`, `checkout`, `merge`, `pull`, `push`. No `rebase`, `stash`, `--force` or history rewriting. Others only for these jobs; anything else, ask first:
- `worktree`: lanes and the gate folder.
- `reset --keep`: take a failed merge back out.
- `bisect`, `blame`: find what broke, and who changed a line.
- `branch -D`: a branch the user said to drop, or an old `jod/ship-read/*`.
- `revert -m 1 <merge>`: undo a pushed merge on `main`; `revert <commit>` to bring that work back on `development`.
- `clean`, `checkout --force`: only inside the gate folder, and only by `jod.sh`.
