---
name: jod-hotfix
description: "Fix something wrong in production now, without shipping what is waiting on development. Branches from main, makes the smallest fix with a failing test first, has it reviewed, runs the full gate and a production check, merges into main only after a yes, then merges main back into development so the two never drift. Runs when you ask, or when /jod:ship blocks on a small issue that is already in production. Never a PR. Also when the user types /jod:hotfix."
---

# /jod:hotfix

Bug report: the user's description

**Asks:** one short question that names the decision, the options and your recommendation, then stop and wait. Silence is not a yes. Use the prompts below verbatim where given.

**Git:** basic commands only ([branches.md](../jod-engineering/references/branches.md) §3). **`jod.sh`** is `sh "<folder of the jod-engineering skill>/scripts/jod.sh"`. **Never** open a PR, force-push, commit on `main` directly, or merge anything but the hotfix branch into `main`.

The one path into `main` besides `/jod:ship`. It ships a fix **without** the commits waiting on `development`, so it is only for something already wrong in production. Branch names and how production runs come from `.claude/jod.md`.

**When it runs:** you ask for it, or `/jod:ship` blocks on a small issue that is already in `main` and you say yes. Anything that isn't broken in production yet is fixed on `development` (`/jod:fix`, `/jod:land`, `/jod:ship`).

## Context
- Branch: run `git branch --show-current`
- Status: run `git status --short || true`
- Waiting on development: run `git log --oneline main..development 2>/dev/null | wc -l`
- Left running by jod: run `cat ~/.jod/proc/* 2>/dev/null || echo "none"`

## 1. Start
- Read `.claude/jod.md` (missing → offer `/jod:init`) and check for leftovers (`jod.sh proc list`).
- **A clean tree.** With uncommitted changes, open [land](../jod-land/SKILL.md) as a file and follow it first (not as a command: only the user can start it) (skip its final 'what next?' question), then continue. Never carry work onto `main`; if land ends blocked, stop.
- `git checkout main`, `git pull`, then `git status`: `main` must be level with `origin/main`. Note its commit (`git log -1 --format=%H`): this is what production runs.
- `git checkout -b jod/hotfix/<slug>`. One hotfix at a time; if a `jod/hotfix/*` branch already exists, ask **'`<branch>` is an unfinished hotfix: continue it or drop it?'** and wait.

## 2. Is it hotfix-sized?
Reproduce it **on `main`** (the code production runs), and show the failing output. If it doesn't reproduce on `main`, it isn't in production: go back to `development`, say so and stop.

A hotfix is allowed only when all hold:
- the fix is small: about 30 changed lines or fewer, no refactor, no cleanup on the side;
- no dependency, migration, schema, env var, infra or deploy change (anything one-way);
- it needs nothing that is only on `development`.

If any fails: stop and ask **'This is not hotfix-sized: <why>. Fix it on `development` with `/jod:fix` instead? yes/no'** and wait. If it touches money, auth, permissions or user data, also ask **'This touches <area>. Go on with a hotfix? yes/no'** and wait.

## 3. Fix it, test first
As [fix](../jod-fix/SKILL.md) does: find the cause backward from the symptom (cite `path:line`), write a regression test that fails first, make the smallest change that turns it green, then revert the fix once to see the test fail again. Hunt the same bug nearby, but fix only what production needs; the rest goes in 'Noticed, not done'. Commit on the hotfix branch: `fix(scope): …`, with a short body.

## 4. Prove it can't hurt production
All of this runs on the hotfix branch, which is `main` plus the fix, so what you test is exactly what ships.
1. **Review** `git diff main...jod/hotfix/<slug>` with [review.md](../jod-engineering/references/review.md) by a fresh reviewer, never the session that wrote the fix (a background subagent or Orca worker, else yourself once more with the doubt pass). Real findings are fixed with a test; the rest are skipped with a reason.
2. **Deploy audit** of the same diff, with [ship](../jod-ship/SKILL.md) §2's list: env vars, dependencies, data, users and clients, infrastructure, outside code, and the rollback. Any item that isn't a no-op blocks the hotfix.
3. **Gate and production check** ([verify.md](../jod-engineering/references/verify.md)) on `jod/hotfix/<slug>`: typecheck, all suites and builds with `jod.sh run --fresh` (nothing reused), then start the built output and smoke-test the fixed path and one unrelated path.

**Verdict:** a table of each check → pass/fail, then **HOTFIX** or **BLOCK**. Never push red. A production check that couldn't run is a BLOCK, except the container image and what the profile lists under "Not checked locally" (report those); the user may accept the risk in chat ('accept the risk: <what wasn't verified>'), and you record it.

On BLOCK: say what failed. Fix it on the branch and re-run §4, or drop the hotfix (`git checkout development`, then `git branch -D jod/hotfix/<slug>` after a yes).

## 5. Merge into main
Ask **'Merge hotfix `<slug>` into `main` and push now? <the fix in one line> · gate green · rollback: <how>. yes/no'** and wait, always, whatever the profile says about deploys.

```
git checkout main && git pull
git merge --no-ff jod/hotfix/<slug> -m "Hotfix: <one-line summary>"
git push origin main
```
- **`git pull` brought new commits:** `main` moved since the gate, so the tested result is not what would ship. Go back to §4.
- **Conflict:** `git merge --abort`, return to `development` and report.

## 6. Bring development up to date
Right away, in the same run: the fix is now in `main`, and `development` must have it before anything else happens.
```
git checkout development && git pull
git merge main
```
- **Conflict:** trivial only if both sides can be kept verbatim; otherwise ask **'Conflict in `<file>` lines `<a>–<b>`: keep ours, keep theirs, or combine? I recommend `<x>`.'** and wait.
- `development` now holds the fix next to unreleased work. Run the typecheck and the tests of the touched packages (and the regression test). Red: fix it on `development` with a test.
- `git push origin development`.
- **Can't finish:** say it first and loudly: "`main` has the hotfix, `development` does not", with what is left. Never end a run with them apart.

## 7. Clean up
- `git branch -d jod/hotfix/<slug>` (safe: merged). Stop its processes; the gate folder stays.
- **Prove it:** `git branch` lists only `development` and `main`; `git status --short` is empty; `git log --oneline development..main` is empty (development contains `main`).

## Rollback
Not part of the run; the report states it. On `main`: `git revert -m 1 <hotfix merge hash>`, then push, then merge `main` into `development` as in §6. Never reset or force-push `main`.

## Report
Report as a hotfix note ([reports/hotfix.md](../jod-engineering/references/reports/hotfix.md)):
- **Heading:** hotfixed, with the merge `hash` on `main`.
- **Symptom, cause (`path:line`), fix.**
- **Proof:** the failing-first test, the review, the deploy audit, the gate table with counts, the production check.
- **Development:** merged `main`, tests on the result, pushed; the hash.
- **After deploy:** numbered steps (usually none).
- **Rollback:** the revert command with the hash.
- **Verify in production:** how to see it fixed, and what a failure looks like.
- **Branches:** only `development` and `main` remain; `0 left running`.
- **Next:** deploy, and confirm you're back on `development`.
