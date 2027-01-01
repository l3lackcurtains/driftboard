---
name: jod-land
description: "Review, test, commit and merge finished work into development, then push. Small and normal tasks land themselves; run this for everything else: risky work, your own edits, other branches, or a whole batch. Runs the full suites once in a separate folder, deletes merged branches, and says when there is enough to ship. Never commits to main. Also when the user types /jod:land."
---

# /jod:land

Options: from the request (slugs = land only those; `no-push` = merge but don't push)

`/jod:land` keeps `development` reviewed and green; `/jod:ship` releases it to `main`. No PRs. Branch names, commit style and the never-stage list come from `.claude/jod.md`.

**Asks:** one short question with the options and your recommendation, then stop and wait. Silence is not a yes. **Git:** basic commands only ([branches.md](../jod-engineering/references/branches.md) §3).

**`jod.sh`** below is `sh "<folder of the jod-engineering skill>/scripts/jod.sh"`, run from the repo.

**Read now:** the profile, [verify.md](../jod-engineering/references/verify.md), [review.md](../jod-engineering/references/review.md). Open anything else only when a step needs it.

## Scope
- **One change** (a slug, or called by `/jod:task` or `/jod:fix` for what it just built): land only that change, meaning its lane, or in place the files it changed. Every other edit, branch and plan stays as it is: no sweep, no waiting for other builders, no clean-up of other branches. If `development` has unpushed commits that no land reviewed, commit but don't push, and say that a full `/jod:land` will.
- **Everything** (no slug): all finished work, however it was made: jod tasks, another tool, or the user's own edits, commits and branches. Afterwards only `development` and `main` remain, apart from the exceptions in §1.

## Context
- Branch: run `git status -sb | head -1`
- Changes: run `git status --short || true`
- Other branches: run `git branch --no-merged development 2>/dev/null || true`
- Worktrees: run `git worktree list`
- Plans: run `ls .claude/plans 2>/dev/null || echo "none"`
- Left running by jod: run `cat ~/.jod/proc/* 2>/dev/null || echo "none"`

## 1. Start
1. `jod.sh proc list`: anything left from another session, ask before stopping it.
2. **Be in the main checkout, on `development`, and `git pull`.** On `main` with edits: `git checkout development` carries them along (if git refuses, ask). On another branch: commit its work there, then land it as a branch. No `development` yet: ask **'Create `development` from `main` and push it?'**. Diverged from upstream: merge it.
3. **Find the work** (everything scope):
   - uncommitted files here, whoever made them;
   - uncommitted files in other worktrees: commit them on that branch (a detached one gets `jod/chore/<slug>` first). Ignore the gate folder (`.jod/gate/…`), which holds no work;
   - unpushed commits made on `development` by hand, and commits made directly on `main` (merge `main` into `development`);
   - plans with `status: built`, and every other local branch with commits `development` lacks. Write a short plan for a branch that has none.
   - Nothing at all: say "nothing to land; ready for a new task" and stop.
4. **Wait for builders** (everything scope): land the batch when each plan is `built` or `blocked`, never files someone is still editing. A builder that stopped without reporting: ask **'Builder for `<slug>` stopped without reporting: resume it, or land what it has?'**

**Exceptions, the only things that stay behind:**
- **Never committed:** secrets, env files (except examples), scratch files, build output, the never-stage list. Report them; don't delete them.
- **Blocked work:** ask **'`<branch or paths>` is blocked: <why>. Fix it now (recommended), keep it, or drop it?'**
- A `jod/hotfix/*` branch in progress, a branch with no shared history (`gh-pages`), or one the profile keeps.

## 2. Review
Give each change the review its size calls for ([review.md](../jod-engineering/references/review.md) §2). Lanes are reviewed in parallel, each by someone who didn't build it ([phases/review.md](phases/review.md)); a fresh reviewer for in-place work reads `git diff HEAD -- <files>`, and nobody edits those files meanwhile. Fix real findings with a regression test; skip the rest with a one-line reason.

## 3. In-place work
1. Read the whole diff and group it into logical changes. Work with no plan is judged on what it evidently does.
2. Test it ([phases/test.md](phases/test.md)), and check it live if a user sees it ([phases/check.md](phases/check.md)).
3. **Overwrite check:** in `git diff --numstat`, look at any file with 10 or more deleted lines and more deleted than added, and any test file with deletions. Restore what was dropped by accident.
4. **Stage by name,** never `git add -A` or `.`; glance at the staged diff for secrets.
5. **Commit** each logical change in the repo's style, with a short why. Refactors go first, on their own; tests go with their code.

## 4. Lanes, one at a time
Oldest first, after §3, each once its review is done. Note the landing point first: `git log -1 --format=%H development`.
1. **Catch up:** write the branch's tip into its plan (`tip:`), then `git merge development` in its worktree. Resolve a conflict yourself only when both sides can stay word for word. Otherwise ask **'Conflict in `<file>` lines `<a>–<b>`: keep ours, keep theirs, or combine? I recommend `<x>`.'**
2. **Test** it in its worktree, then the overwrite check on `development...<branch>`, then the live check. Red: fix it on the lane. Still red after two rounds: `status: blocked`, leave it out, go on.
3. **Merge** in the main checkout: `git merge --no-ff <branch> -m "Merge <branch>: <title>"`, and set `status: landed`. If a live check that had to wait for the merge fails, undo that merge (`git reset --keep HEAD^`) and send the lane back.

## 5. Full gate, once
After the last commit or merge, in the gate folder ([verify.md](../jod-engineering/references/verify.md) "Gate"), never in the main checkout: full suites, typecheck and build of every package touched and every package that uses it, plus lint of the changed files. Only docs or comments changed: skip it and say so.
- **Red from in-place work:** fix it on `development` with a test and run the gate again.
- **Red from a lane:** find which one by the files (or `git bisect` in the gate folder). `git reset --keep <landing point>`, mark it `blocked`, reset each lane that landed after it to its `tip` (in its own worktree), and land those again.
- **Never push red.**

## 6. Push and clean up
1. `git push origin development`, unless `no-push`. Failed: retry once, then report the error; the next run pushes it. Never force-push, never push `main`.
2. **Landed lanes:** stop their processes, remove worktree and branch the runner's way ([runner-orca.md](../jod-engineering/references/runner-orca.md) or [runner-local.md](../jod-engineering/references/runner-local.md)), delete the plan. Delete the plans of landed in-place work too.
3. **Everything scope only:**
   - Plans still `planned`: open, build and land them in this same run ([lanes.md](../jod-engineering/references/lanes.md) §3).
   - Delete every branch merged into `development` with `git branch -d`, its worktree, and its merged copy on origin. An unmerged branch is deleted only on 'drop'. Never delete `development` or `main`.
   - Check: `git branch` shows only `development` and `main`, and `git status --short` is empty, apart from the exceptions.

## Report
In the shape of [reports/land.md](../jod-engineering/references/reports/land.md): what landed (commits, review, checks with counts, live check), what didn't and why, branches cleaned, files left alone, processes.

End with `jod.sh waiting`. If it says "suggest a release", add one line: **Ready to ship: `<n>` changes, the oldest `<age>`. Run `/jod:ship` when you want them live.** It is a suggestion: never start a release from it. Otherwise end with "What would you like to work on next?"
