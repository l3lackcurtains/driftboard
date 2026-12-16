---
name: jod-land
description: "Step 1 of 2. Land everything on development: all uncommitted work (jod tasks, fixes and direct edits alike) and every other branch. Waits for the whole batch, reviews each change, tests it, live-checks it, commits it and merges it into development, runs the full suites once, pushes and deletes the merged branches, so only development and main remain. This is where work gets tested. Never commits to main."
---

# /jod-land

Options: from the request (slugs = land only those lanes, and skip the sweep of other work; `no-push` = merge but don't push)

**Asks:** one short question that names the decision, the options and your recommendation, then stop and wait. Silence is not a yes. Use the prompts below verbatim where given.

**Git:** basic commands only ([branches.md](../jod-engineering/references/branches.md) §5).

**The goal:** after a run, everything done is reviewed and on `development`, and the only branches left are `development` and `main`. It doesn't matter how the work was made: `/jod-task`, `/jod-fix`, another tool, or the user editing, committing or branching by hand. All of it is in scope without asking. A branch or change survives a run only as one of the exceptions in §1, and the report names each.

One run lands the whole pending batch. Step 1 of 2: `/jod-land` keeps `development` reviewed and green; `/jod-ship` (step 2) is the only thing that releases it to `main`. No PRs. `/jod-task` and `/jod-fix` only build: **the review, the tests, the live check and the merge all happen here.** The branch names (defaults `development` and `main`), commit style and never-stage list come from `.claude/jod.md`; lanes and runners from [lanes.md](../jod-engineering/references/lanes.md), and the full branch map with who commits where from [branches.md](../jod-engineering/references/branches.md).

## Context
- Branch: run `git branch --show-current`
- vs origin: run `git status -sb | head -1`
- Changes: run `git status --short || true`
- Other branches: run `for b in $(git branch --format='%(refname:short)' 2>/dev/null); do printf '%s %s commits ahead of development\n' "$b" "$(git log --oneline development..$b | wc -l)"; done`
- Worktrees: run `git worktree list`
- Plans: run `ls .claude/plans 2>/dev/null || echo "none"`
- Left running by jod: run `cat ~/.jod/processes.json 2>/dev/null || echo "none"`

## 1. Start
- **Sweep** leftover processes ([processes.md](../jod-engineering/references/processes.md) §3).
- **Be in the main checkout, on `development`.**
  - **On `main`:** never commit there. Move uncommitted work by running `git checkout development` (your edits come along; if git refuses, ask). If `development` doesn't exist yet, ask **'Create `development` from `main` and push it?'** and wait; on yes, `git checkout -b development main && git push -u origin development`.
  - **On another branch** (made by hand or by another tool): commit its uncommitted work there as in §3, then check out `development` and land that branch with the others (§4).
  - Run `git pull`. If `development` and its upstream have diverged, `git merge` the upstream (conflicts as in §4.1).
- **Find the work** (all of it; none of these needs permission to be included):
  - **Uncommitted, here:** every modified, deleted and untracked path in this checkout: a single task or fix, the user's own edits, another session's finished edits. Match the `status: built` plan if there is one. No plan is fine: review it against what the diff is evidently doing.
  - **Uncommitted, in other worktrees** (`git worktree list`): run `git status --short` in each. Review it and commit it on that worktree's branch, then land the branch. A detached worktree with changes gets a branch first (`git checkout -b jod/chore/<slug>`). Leave `/jod-ship`'s read-only checkouts alone.
  - **Committed directly, not yet reviewed:** commits made on `development` by hand and not yet pushed (`git log origin/development..development`), apart from ones an earlier land reviewed. They go through the §3 review, tests and live check; fixes are new commits.
  - **Committed directly on `main`:** if `git log --no-merges development..origin/main` or `development..main` shows commits, `git merge` that `main` into `development` and review what it brought in. This only reads `main`.
  - **Lanes ready to land:** plans in `.claude/plans/` with `status: built` whose branch exists (only the slugs given, if any), oldest first.
  - **Every other branch:** any local branch other than `development` and `main`, `jod/*` or not, with commits in `development..<branch>`. Write a short plan for one that has none (`kind`, `branch`, `status: built`, title and steps from the commits) and land it through §2–§5. Merged ones only need deleting (§6).
  - **Nothing:** only if there is no uncommitted work, no unreviewed commit, no branch besides `development` and `main`, and no `building` or `planned` lane (or in-progress in-place task): say "nothing to land; ready for a new task" and stop.
- **Wait for the batch:** if any plan is `building` (or an in-place task is still running), wait until every task in this batch is `built` or `blocked` before §2 — never land half a batch, and never commit files a running task is still editing. With slugs given, wait only for those. Check builder state the runner's way and post a status line like `waiting for 2 builders: <slugs>`. If a builder has exited without reporting, ask **'Builder for `<slug>` stopped without reporting: resume it, or land what it has now?'** and wait. A user stop (Esc) stops the wait.
- **Exceptions** (the only things that may stay unlanded or unmerged):
  - **Never committed:** secrets, env files (except examples), scratch or debug files, build output and the profile's never-stage list. List them under 'Left alone'; don't delete them.
  - **Blocked:** a `blocked` plan, or work that goes `blocked` in this run (red or a failed review after two rounds). Ask **'`<branch or paths>` is blocked: <why>. Fix it now (recommended), keep it for later, or drop it?'** and wait. On 'fix', fix it and land it here; on 'drop', discard it.
  - **A hotfix in progress:** a `jod/hotfix/*` branch is `/jod-hotfix`'s; leave it and report it. A merged one is deleted like any other.
  - **Not mergeable work:** a branch with no common history with `development` (`gh-pages` and the like), or one the profile says to keep: leave it and report it.
  - **Planned lanes** are not exceptions: they are opened in §6 and landed in this same run.

## 2. Start the lane reviews
Once the batch is ready (§1), start a reviewer for every branch to land (each counts as a lane from here on), in parallel ([phases/review.md](phases/review.md)). They only read, so they run while you do the in-place work; the tests wait for them.

## 3. In-place work
1. **Know the change.** Read the full diff (`git diff HEAD`, plus `git status` for new files, plus the unreviewed direct commits from §1) and group it into logical units, one per feature or fix. Changes with no plan or not made in this session are reviewed and landed like the rest; say in the report which they were. Only §1's exceptions stay out.
2. **Review** with [review.md](../jod-engineering/references/review.md) against its plan (the plan file, or the one in this conversation), with the doubt pass for its risky decisions ([phases/doubt.md](phases/doubt.md)). **Real** = a defect with a concrete failure scenario in code this change touched, confirmed in the code; a style preference, a pre-existing defect or a hypothetical is not real (report it as 'Noticed, not done'). Fix real findings with a regression test per bug; skip the rest with a one-line reason.
3. **Test** ([phases/test.md](phases/test.md)) and **live check** if a user sees it ([phases/check.md](phases/check.md)).
4. **Overwrite check:** `git diff --numstat`. Flag any file with **≥ 10 deleted lines and more deletions than additions**, and any test file with deletions: read `git diff HEAD -- <file>` and confirm no test case, assertion or helper was silently dropped (a rewrite, not an edit). Restore what was lost and note it in the report.
5. **Stage explicitly** (never `git add -A` or `git add .`). Never stage env files (except examples), secrets, worktrees, scratch or debug files, build output, or anything on the profile's never-stage list. Glance at the staged diff for secrets.
6. **Commit** in the logical groups, in the repo's style (`git log --oneline -15`), with a short bullet body of what and why (use a heredoc). A refactor or rename goes in its own commit, before the feature; tests go with the logic they cover; never a commit that doesn't build.

## 4. Each lane, one at a time
**Land every ready lane in this run**, not just the first: after each merge, `development` holds that lane plus all the lanes landed before it, and the gate (§5) checks the whole batch. Lanes are tested one after another, never in parallel: each test run is real load on the user's machine. A lane enters this loop once its review is done and its fixes are committed (§2); take them in plan order, oldest first, as they become ready.

Note the landing point first: `git log -1 --format=%H` on `development`, after §3.

1. **Catch up.** Record the lane's own tip in its plan first (`tip: <git log -1 --format=%H <branch>>`), then, in the lane's worktree, `git merge development` (it now holds the lanes landed before this one). **Trivial** = a textual conflict where both sides' edits can be kept verbatim with no behavioral choice (e.g. two lanes adding different lines to a README). Anything else — overlapping edits to the same code lines, one side changing code while the other changes its test or expectation, a dependency or schema change, or any choice about which behavior wins — is **not trivial**: stop and ask **'Conflict in `<file>` lines `<a>–<b>`: keep ours, keep theirs, or combine? I recommend `<x>`.'** and wait. Never guess. The recorded tip is what lets §5 take a lane back out cleanly.
2. **Review done:** its findings are fixed on the lane or skipped with a reason ([phases/review.md](phases/review.md) §4). A lane the review blocked stays out.
3. **Test** in the lane's worktree ([phases/test.md](phases/test.md)) on the files the lane changed (`git diff --name-only development...<branch>`), then the **overwrite check** on `git diff --numstat development...<branch>`, then the **live check** for steps the plan tags user-visible ([phases/check.md](phases/check.md) says where: the lane's worktree when jod may start dev servers, otherwise right after the merge in step 4).
   - **Red:** fix it in the lane's worktree (a regression test per bug, committed on the lane). **Red that won't go green** in two rounds: set the plan's `status: blocked` with what failed, leave the lane unmerged, and go on to the next lane.
4. **Merge** it into `development` in the main checkout: `git merge --no-ff <branch> -m "Merge <branch>: <plan title>"`. A live check that runs after the merge and fails undoes just this merge (`git reset --keep HEAD^`, which leaves the lane branch as it was) and sends the lane back.
5. Set the plan's `status: landed`.

## 5. The full gate for what landed
Once, after the last merge, in the main checkout ([verify.md](../jod-engineering/references/verify.md) "Per change", heavy-run lock held), for the packages touched since the landing point (`git diff --name-only <landing point>..HEAD`): the full suites of every touched package, plus the typecheck and build of every touched app, with exact counts. Lint only the changed files, without auto-fix.
- **Green:** go on.
- **Red:** find what broke it: map the failing files to the lanes that touched them; if that doesn't identify one, `git bisect` over the merges since the landing point. If the culprit is in-place work (committed before the landing point), fix it on `development` with a regression test and re-run the gate; don't reset past the landing point. Otherwise undo the lane merges with `git reset --keep <landing point>`. Set the culprit's plan to `status: blocked` with the failure. Every lane landed after the culprit caught up with a `development` that held it, so reset each of those branches to the `tip` recorded in its plan (in its worktree: `git reset --keep <tip>`), then land them again from §4.1 without the culprit, and re-run the gate. **Never push red.**

## 6. Push and clean up
- Push `development` unless `no-push`; if the push fails (network, SSH), retry once, then report the error: the work is committed, and the next run pushes it. Never force-push, never open a PR. **Never commit to or push `main` here.**
- For every landed lane: stop anything registered for its worktree ([processes.md](../jod-engineering/references/processes.md) §2), remove its worktree and branch the runner's way, then delete its plan.
- **Waiting lanes:** if plans are still `planned` (they waited for a lane slot), open the oldest now ([lanes.md](../jod-engineering/references/lanes.md) §4, steps 3–5), up to `Parallel tasks`, wait for them to finish as in §1, then land them through §2–§5 in this same run. Repeat until no `planned` or `building` lanes remain; only `blocked` lanes may stay unlanded, and they go in the report. Don't push until the whole batch is green.
- **Delete every other branch** (after the waiting lanes, never before — they may still need theirs):
  - **Merged into `development`** (`git branch --merged development`, all names, not only `jod/*`, including ones merged by hand): stop anything registered for its worktree, remove the worktree if one still exists (never the main checkout), delete the branch with `git branch -d` (safe: it refuses unmerged work), and delete a leftover plan.
  - **Its copy on origin:** once `development` is pushed, for each branch deleted here whose remote branch is fully merged (`git branch -r --merged origin/development`), `git push origin --delete <branch>`. Skip with `no-push`. Remote branches that had no local branch are listed in the report, not touched.
  - **Stale `jod/ship-read/*`:** throwaway release-check branches from an interrupted `/jod-ship`. Confirm in `git worktree list --porcelain` that none is checked out, then `git branch -D <branch>` each and prune worktrees.
  - **Unmerged:** never delete without the 'drop' answer from §1.
  - **Never** delete `development` or `main`.
- **Prove it:** `git branch` should list only `development` and `main`, and `git status --short` should be empty. Anything else must be one of §1's exceptions; if it isn't, go back and land it.
- Delete in-place plans whose work is now committed, and `.claude/plans/` if it's empty.
- Every process you started is stopped ([processes.md](../jod-engineering/references/processes.md) §2).

## Report
Report as a land log ([report.md](../jod-engineering/references/report.md) → `/jod-land`):
- **Landed:** a table of branch (or "in place", "direct commits") · commits · review (reviewer, fixed / skipped) · checks (exact counts) · live check.
- **Fixes:** the incident note of each fix lane ([report.md](../jod-engineering/references/report.md) → `/jod-fix`).
- **Waited for:** builders you waited on, with their status when they finished.
- **Not landed:** each task left `blocked` (or `building` after a user stop), and why.
- **Branches cleaned:** every branch deleted, local and on origin, with its worktree.
- **Branches left:** `only development and main`, or each other branch and the §1 exception that kept it. Remote-only branches: listed, not touched.
- **Left alone:** uncommitted paths that must never be committed (§1), and why.
- **Processes:** `0 left running`, or what is and why.
- **On development:** the number of commits since `main` (`git log --oneline main..development`), as a fact, not a prompt to release.
- **Next:** ask "What would you like to work on next?" and wait for the task. Never offer `/jod-ship` unprompted; the user decides when to release.
