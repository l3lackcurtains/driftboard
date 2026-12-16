---
name: jod-ship
description: "Step 2 of 2, and the only thing that touches main. Final cross-commit review of everything on development, the full gate, a production-readiness check that runs the release the way production does (direct, Docker Compose, Kubernetes…), then merge development into main and return to development."
---

# /jod-ship

Options: from the request (`verdict-only` = run the review and the checks, report, don't merge)

**Asks:** one short question that names the decision, the options and your recommendation, then stop and wait. Silence is not a yes. Use the prompts below verbatim where given.

Step 2 of 2. `/jod-land` (step 1) reviews work and commits it to `development`; `/jod-ship` releases `development` to `main`. **This is the only place `development` goes into `main`.** The one other way in is `/jod-hotfix`, for a fix to something already broken in production. No PRs, no other branches into `main`. The branch names, how production runs, and whether pushing `main` deploys all come from `.claude/jod.md` (defaults: `development` → `main`). The full branch map, including the throwaway release-check branch, is in [branches.md](../jod-engineering/references/branches.md).

## Context
- Branch: run `git branch --show-current`
- Status: run `git status --short || true`
- Commits ahead of main: run `git log --oneline main..development 2>/dev/null | wc -l`
- Waiting for main: run `git log --oneline main..development 2>/dev/null | head -40 || true`
- Left running by jod: run `cat ~/.jod/processes.json 2>/dev/null || echo "none"`

## 1. Preconditions
- **Pending work lands first.** If there are uncommitted changes, another branch or worktree with commits, an unreviewed commit, or a lane that isn't landed, run [land](../jod-land/SKILL.md) yourself before anything else: read it and follow it to the end, then continue here (skip its final 'what next?' question; ship goes on). Don't commit anything in ship itself, and don't ask first: running ship is the go-ahead for both. If land ends with blocked work or a red gate, stop and report: nothing ships. Land only reads `main`; it never touches it.
  - **Profile-only fast path:** if `.claude/jod.md` is the only uncommitted path (a profile edit, no code), ask **'Commit only `.claude/jod.md` as `chore(profile): <what changed>` and continue?'** and wait; on yes, commit just that file on `development`, then continue. On no, run land. Never widen this to code, plans or other files.
- **Branch:** after land you are on `development`; ship runs only there.
- **In sync:** run `git pull`, then `git status`. If `development` is only ahead of `origin/development`, push it yourself (`git push origin development`) and go on; never stop for that or tell the user to run another command. If the pull or push fails (network, SSH), retry once, then stop, quote the error and say to run `/jod-ship` again. `main` must not have commits that `development` lacks, apart from earlier release merges (`git log --no-merges development..origin/main` must be empty). If it has any, stop and report them: someone touched `main` directly (`/jod-land` reviews them into `development`).
- **Commits ahead:** count what's waiting with `git log --oneline main..development`. If it is 0, say "nothing to ship: `development` has no commits ahead of `main`" and stop before any review, cleanup, gate or merge. Otherwise report the count: it is the whole release scope. Only committed changes count, and land has just committed any pending ones. A ship is due only when the user asks for it; never start one from a report's `Next:`.

## 2. Start the read-only checks, in parallel
Two checks only read the release, so they run side by side while you do the cleanup (§3); the gate (§4) waits for both. First pin what they read: `S=$(git log -1 --format=%H development)`, and give them a checkout of it that nobody edits (no install: they only read). With Orca, make it through Orca, or Orca can't start workers there: `orca worktree create --name ship-read-<short S> --base-branch $S --branch jod/ship-read/<short S> --setup skip --no-parent --json` (a throwaway branch at `$S`). Otherwise `git worktree add --detach <system temp>/jod-ship-read-<short S> $S`. Start them the runner's way ([runner-orca.md](../jod-engineering/references/runner-orca.md), [runner-local.md](../jod-engineering/references/runner-local.md)): Orca workers (the profile's `Reviewer agent` or the run's agent — a fresh session, never one that built the release; switch agents only if one cannot start or sign in, [definition](../jod-engineering/references/runner-orca.md#agents-in-a-run)), background subagents, or, inline, yourself one after the other. Each gets a self-contained, read-only brief: that checkout's path (Orca: `--worktree path:<it>`), the range `main...$S` (the pinned sha, not the branch name), the profile's absolute path, "change nothing", and "return findings as `path:line` · what's wrong · the failure scenario · confidence". Include the `/jod-land` disposition list — lane-review findings that were fixed or skipped, each with its one-line reason — so cross-commit reviewers don't re-report an issue already ruled out; a skipped finding comes back only when cross-commit context changes it.
- **Release review** of the combined diff `main...$S` with [review.md](../jod-engineering/references/review.md), limited to what the per-lane reviews in `/jod-land` couldn't see:
  - risk triage of HIGH files (§1);
  - cross-commit issues (§4): lanes that interact, leftovers, half-finished work, backfills, breaking API fields, permission changes;
  - [principles](../jod-engineering/references/principles.md) gaps that only show across the release: missing indexes, unscoped queries, non-idempotent writes, schema changes that break existing data.

  Skip it only if **every** waiting commit changes just Markdown/docs, comments, or non-executable config that no runtime, build or deploy step reads. Any code, dependency, schema, migration, env, Docker/CI or `.claude/jod.md` change means run it. When skipping, list the files that qualified.
- **Deploy audit** of `git diff main...$S`:
  - **Env vars:** are new ones in the production env example? Are they set on the server? Does each fail at startup when missing, rather than falling back? (Grep for `env.X || '…'` / `?? '…'` on secrets, auth, CORS and URLs.)
  - **Dependencies:** changes, and anything imported at runtime but installed only for development.
  - **Data:** migrations and backfills, their order relative to the deploy (expand → deploy → contract), and schema or index changes to existing data.
  - **Users and clients:** permission or plan-limit changes for existing users; removed or renamed API fields.
  - **Infrastructure:** changes to Dockerfiles, compose files, manifests or charts, ports, health checks and resources.
  - **Outside code:** vendor dashboards, prices, app settings, DNS, compliance items.
  - **Rollback:** how to undo this release (redeploy the previous image or commit; revert the merge). Flag anything one-way: migrations that can't be reversed, data backfills, external side effects.

With Orca, start both from one shell command, then go on with §3; Orca wakes you as each reports.

## 3. Release cleanup
While the checks run: [cleanup](../jod-cleanup/SKILL.md) with the `release` scope over the commits waiting. It lists what the release adds or leaves behind (bad comments, debug leftovers, commented-out code, code and files these commits made unused), and asks which to clean.
- **Cleaned:** one `chore(cleanup): …` commit per kind on `development`, pushed.
- **Skipped or declined:** list the open items in the report.
- **`verdict-only`:** list the candidates; change nothing.

## 3b. Take the findings back
When both checks have reported, remove the read-only checkout. Release the check workers first (Orca: `orca orchestration worker-release --dispatch <id>` for each): on Windows their open terminals keep the folder locked. Then Orca: `orca worktree rm --worktree branch:jod/ship-read/<short S> --force --json` and `git branch -D jod/ship-read/<short S>`; otherwise `git worktree remove --force <path>`. `--force` is safe here: nobody worked in it, so anything uncommitted in it came from other tools (a code indexer's cache). On Windows a long path can fail with `Filename too long`: confirm the path is this throwaway checkout in `git worktree list --porcelain`, remove it with `rm -rf <path>` (Git Bash) or `rmdir /s /q <path>` (cmd), then `git worktree prune`, and confirm no worktree remains at that path.
- **`verdict-only`:** list the findings and the fixes they'd need; change nothing.
- **Keep findings with confidence ≥ 80**; confirm each in the code yourself by opening the cited lines and tracing the failure scenario before acting on it. Pre-existing defects are 'Noticed, not done'.
- **Small fix:** ≤ 20 changed lines in one file, no new dependency, and no change to money/auth/permission/data/schema/migration/env/infra/deploy code or to the profile, with a regression test you can run. Fix it on `development` with that test, run the focused test, commit `fix(scope): …`, push. The gate below tests it with everything else.
- **Anything else is a BLOCK**, including a finding you can't classify: it goes through `/jod-fix` (a lane) and `/jod-land`, then `/jod-ship` again.
- **A small issue that is already in production** (it also reproduces on `main`): offer **'This bug is already live. Fix it now with `/jod-hotfix` (recommended), or fix it on `development` and ship again?'** and wait. A hotfix doesn't ship the rest of the release; `development` gets `main` back when it is done. Never build a feature-sized fix inside a release.
- Deploy-audit items that are steps, not bugs (set an env var, run a migration), go into the runbook.
- **What the checks didn't see:** the cleanup and fix commits made since `$S`. Review and deploy-audit `git diff $S..development` yourself, with the same lists (it's small: deletions, a dependency removed, a fix or two), before the gate.

## 4. Gate, in one clean checkout
Everything heavy runs once, in one place, holding the heavy-run lock ([processes.md](../jod-engineering/references/processes.md) §4), one check after another; refresh the lock's `owner` time before each step, so a long gate doesn't look stale to other sessions. Collect every result; don't stop at the first failure.
1. **Clean checkout:** `git worktree add --detach <system temp>/jod-ship-<short sha> development` (detached: the main checkout already has `development` checked out, and git won't check out one branch twice), then the frozen install there, once. Both checks below use this checkout and this install: it catches files missing from git and builds that only work on your machine, without installing twice.
2. **Code gate** ([verify.md](../jod-engineering/references/verify.md) "Full gate"), in the clean checkout:
   - typecheck everything;
   - all test suites (exact counts, workers capped at half the cores) plus e2e for changed areas;
   - production builds;
   - lint of the changed files.
3. **Production check** ([verify.md](../jod-engineering/references/verify.md) "Production check"), from the same checkout and its production build: run the release **the way the profile says production runs it** (direct process, Docker Compose, Kubernetes, serverless…), with production-like config. Register what you start, smoke-test it, tear it down ([processes.md](../jod-engineering/references/processes.md) §2). This runs locally only; it never deploys anything.
4. **Clean up:** stop everything the gate started, remove the clean checkout (`git worktree remove --force <path>`: it holds only build output; on Windows long paths use the `rm -rf` + `git worktree prune` fallback in §3b), release the lock.

**Verdict:** a table of each check → pass/fail (with counts, or the first error), then **RELEASE** or **BLOCK**.
- A production check that couldn't run (no Docker, no cluster access) counts as **BLOCK**. State exactly what wasn't verified; the user may accept the risk explicitly in chat ('accept the risk: <what wasn't verified>'), and you record that acceptance in the report.
- On BLOCK: list the fixes needed, offer `/jod-fix` (or `/jod-hotfix` for a small issue already in production), and stop.

## 5. Release (on RELEASE, unless `verdict-only`)
If pushing `main` deploys (per the profile), first show the commits, the deploy audit and the post-deploy steps, and ask **'Release to production now? yes/no'**; stop and wait — proceed only on a yes. Otherwise, running `/jod-ship` is the go-ahead.

```
git checkout main && git pull --ff-only origin main
git merge --no-ff development -m "Release: <one-line summary of what ships>"
git push origin main
git checkout development
```
- **Conflict:** abort the merge (`git merge --abort`), switch back to `development`, and report.
- **Never** force-push, open a PR, commit on `main` directly, or merge any branch other than `development` into it (`/jod-hotfix` merges its own branch).

## Report
Report as a release verdict and runbook ([report.md](../jod-engineering/references/report.md) → `/jod-ship`):
- **Heading:** released, with the merge `hash`, or blocked.
- **Gate:** a table of check → result with counts, including the production check (the runtime, what was started, and the smoke results).
- **Checks:** who ran the release review and the deploy audit, and what each found.
- **Review:** findings fixed or skipped, one line each.
- **Release cleanup:** what was cleaned (lines, per kind) and what was left open.
- **After deploy:** numbered steps in order (migrations, env vars, settings).
- **Rollback:** how to undo the release, and anything one-way.
- **Verify in production:** per change, how to see it works and what a failure looks like.
- **Processes:** `0 left running`, and the clean checkout removed.
- **Next:** deploy, and confirm you're back on `development`.
