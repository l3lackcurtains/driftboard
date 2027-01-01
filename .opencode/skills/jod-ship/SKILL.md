---
name: jod-ship
description: "Release development to main in one run: lands pending work, reviews the release in proportion to its risk, fixes what it finds and carries on, reuses the checks land already passed, builds and starts the release in a separate folder (no Docker, never disturbing a running dev app), merges development into main, and checks the live site after an automatic deploy. Also when the user types /jod:ship."
---

# /jod:ship

Options: from the request (`verdict-only` = review and check, report, don't fix or merge)

The only way `development` gets into `main`; `/jod:hotfix` is the one other way in, for something already broken in production. No PRs. Branch names, how production runs, and whether pushing `main` deploys come from `.claude/jod.md`.

**One run, no loops.** Land pending work, fix findings and re-run what a fix affects, all here. Stop only for the reasons in §4 and the release question in §6.

**Asks:** one short question with the options and your recommendation, then stop and wait. Silence is not a yes.

**`jod.sh`** below is `sh "<folder of the jod-engineering skill>/scripts/jod.sh"`, run from the repo.

**Read now:** the profile and [verify.md](../jod-engineering/references/verify.md). Open [review.md](../jod-engineering/references/review.md) when §2 needs a review, anything else when a step points to it.

## Context
- Branch: run `git status -sb | head -1`
- Changes: run `git status --short || true`
- Waiting for main: run `git log --oneline main..development 2>/dev/null | head -40 || true`
- Unmerged branches: run `git branch --no-merged development 2>/dev/null || true`
- Left running by jod: run `cat ~/.jod/proc/* 2>/dev/null || echo "none"`

## 1. Start
- **Pending work lands first:** with uncommitted changes, unmerged branches, or commits no land reviewed, open [land](../jod-land/SKILL.md) as a file and follow it to the end (everything scope), then continue here. Don't start it as a command (only the user can) and don't ask: running ship is the go-ahead. If it ends blocked or red, stop.
  - Only `.claude/jod.md` changed: ask **'Commit only `.claude/jod.md` as `chore(profile): <what changed>` and continue?'**
- **In sync:** on `development`, `git pull`. Only ahead of origin: push it and go on. A pull or push that fails twice: stop and quote the error.
- **`main` has nothing of its own:** `git log --no-merges development..origin/main` must be empty. If not, someone changed `main` directly: stop and say that `/jod:land` brings it in.
- **Nothing waiting:** say "nothing to ship" and stop.

## 2. Review the release
Pin it: `S=$(git log -1 --format=%H development)`. Start the gate (§3) at the same time.

**Deploy audit, always,** yourself, on `git diff main...$S`:
- **Env vars:** new ones in the production example, set on the server, and failing at startup when missing (Grep for `env.X ||` and `??` defaults on secrets, auth, CORS, URLs).
- **Dependencies:** anything used at runtime but installed only for development.
- **Data:** migrations, backfills and indexes, and their order relative to the deploy.
- **Users and clients:** permission or limit changes; removed or renamed API fields.
- **Infrastructure:** Dockerfiles, compose files, manifests, ports, health checks.
- **Outside code:** vendor dashboards, prices, DNS, app settings.
- **Rollback:** how to undo it, and anything one-way.

Steps a person must do go in the runbook, marked **before** or **after** the deploy.

**Release review, when needed.** Land already reviewed each change; this looks for what only shows when they are combined.
- **Skip it** for one landed change with no HIGH file ([review.md](../jod-engineering/references/review.md) §1), or when only docs, comments or inert config changed. Say so in one line.
- **Run it** for several changes, any HIGH file, or when unsure.
- **Who:** one fresh reviewer that didn't build the release (Orca worker, background subagent, or, inline, you). It reads the main checkout, where nobody edits until it reports.
- **Brief:** the range `main...$S`, the profile's path, land's findings already settled, "change nothing and run nothing", review.md §4 as the list of what to look for, and "return `path:line` · what's wrong · the failure scenario · confidence".

## 3. Gate
Follow [verify.md](../jod-engineering/references/verify.md) "Gate" and "Production check", with `$S`: typecheck and suites of every package (mostly reused from land), e2e for changed areas, lint of changed files, the production build of every app, then start the built release and smoke-test it. Collect every result; don't stop at the first failure.

## 4. Fix here, then carry on
- **Keep** findings with confidence 80 or more that you confirmed in the code. Older defects are "Noticed, not done". Skip the rest with a one-line reason.
- **`verdict-only`:** list the fixes needed and change nothing.
- **Fix each on `development`:** a regression test that fails first, the smallest change, `fix(scope): …`. Just remove a leftover the release brought in. No other cleanup.
- **Review the fixes** once, on `git diff $S..development`. A fix in a HIGH file gets a fresh reviewer.
- Push, set `S` to the new tip, and repeat §3; only what the fixes affect runs again.
- **Two rounds at most.**

**Stop and ask only when** the fix is a product decision (behaviour users rely on, a public contract, prices, permissions), needs a new dependency or a data change that can't be undone, is really unfinished feature work, or something is still red after two rounds: **'`<finding>` needs your decision: <a>, or <b>? I recommend `<x>`.'** Then carry on with the answer.

## 5. Verdict
A table of each check → pass, reused or fail (counts, or the first error), then **RELEASE** or **BLOCK**.
- **Couldn't be checked here:** the container image, and whatever the profile lists under "Not checked locally": name it and go on. Anything else: ask **'`<what>` can't be checked on this machine: <why>. Release without it, and remember that for next time? yes / just this once / no'**. On 'yes', add it to that profile line and commit it as `chore(profile): …`. A check that ran and **failed** is never "not checked".
- **BLOCK:** say what's left and what decision it needs. Already broken on `main` too? Offer `/jod:hotfix`.

## 6. Release (unless `verdict-only`)
`development` must be exactly the checked commit, pushed (a profile-only commit from §5 is fine). New commits arrived: take them through §2–§4 first.

If pushing `main` deploys, show the commits, the audit and the before and after steps, and ask **'Release to production now? yes/no'**. Otherwise running `/jod:ship` was the go-ahead.
```
git checkout main && git pull --ff-only origin main
git merge --no-ff development -m "Release: <one-line summary>"
git push origin main
git checkout development
```
Conflict: `git merge --abort`, back to `development`, report. Never force-push, open a PR, commit on `main` (a rollback in §7 is the exception), or merge anything else into it.

## 7. Check it live
Only when pushing `main` deploys and the profile has a live URL.
1. **Wait for the deploy** of this commit with the profile's status command, up to about 15 minutes. No command: wait for the health URL, and say "new version not confirmed".
2. **Look, don't touch:** `GET` the health URL and one page or endpoint per changed area. No sign-ins, forms or writes.
3. **Not finished in time:** say so; that isn't a failure.
4. **Failed or broken** (after one more try): ask **'Production looks broken after the release: <what you saw>. Roll back now (recommended), or leave it and investigate?'** If something in the release is one-way, say so and recommend what is safe instead. On 'roll back':
   ```
   git checkout main && git pull --ff-only origin main
   git revert -m 1 <release merge>
   git push origin main
   git checkout development && git merge main
   git revert <the revert commit>
   git push origin development
   ```
   The last revert keeps the work on `development`; without it, the next release would leave it out. Check live again.

## Report
In the shape of [reports/ship.md](../jod-engineering/references/reports/ship.md): released (merge hash), rolled back or blocked; the gate table; review and fixes; not checked; live result; before and after steps; rollback; how to verify each change in production; processes. End on `development`.
