---
name: jod-init
description: "Create or refresh this repo's Jod profile (.claude/jod.md). Scans the stack and existing patterns, shows what it found, asks how you want to work (mode, workflow, safety, rigor, which patterns are canonical), then writes the profile every Jod skill follows. Works for new, growing and established projects. Also when the user types /jod:init."
---

# /jod:init

Options: from the request (`refresh` = update an existing profile, keeping what the user wrote)

Only this command writes the profile; nothing else adds to it later, except `/jod:ship`, which may extend the "Not checked locally" line after your yes.

The profile is how the rest of Jod adapts to each project: every skill reads `.claude/jod.md` first. Facts come from **evidence in the repo**; preferences come from **the user**. Mark anything you couldn't confirm as `TODO (confirm)`.

## 1. Scan the repo
Gather facts quietly. Use one Explore agent for a large monorepo.
- **Instructions:** `CLAUDE.md`, `AGENTS.md`, `CONTRIBUTING.md`, `README*`, and any docs on conventions or architecture.
- **Stack and layout:**
  - languages, frameworks and their versions;
  - workspaces and packages (`package.json` workspaces, `pnpm-workspace.yaml`, `turbo.json`, `nx.json`, `pyproject.toml`, `go.work`, `Cargo.toml`);
  - the apps and packages folders;
  - the package manager, from the lockfile.
- **Scripts and CI:** package scripts, the `Makefile`, and `.github/workflows/*` or other CI. What CI runs is the source of truth for the gate.
- **Git and release:**
  - branches (`git branch -a`) and the default branch;
  - the commit style (`git log --oneline -20`);
  - whether `development` exists, and what's on `main` but not on it;
  - how production runs: a direct process (a process-manager config or service unit), containers (Dockerfiles and a production compose file), Kubernetes (manifests or charts), or a serverless/static host (that host's config file); plus the health endpoints, the production start command and the production env example. Read this from the files in the repo, without assuming any particular host;
  - CI/CD: does pushing `main` deploy? If so, the live URL and the command that shows a deploy's status (the CI or host CLI the repo already uses).
- **Environment:**
  - the env example files: does local dev point at a shared or production database, queue or cache? (Never print secret values);
  - dev ports and scripts;
  - where logs go;
  - how to see sent emails and queued jobs locally.
- **Testing:** the frameworks, where tests live, and any e2e setup (seeded DB, replica set, emulators). Find the command that runs a single test file or test name in each package (a checked-in wrapper or script if there is one; don't assume `npm test`), the runner's related-tests mode (`jest --findRelatedTests`, `vitest related`, …), and how long the full suite takes.
- **Fast typecheck:** the incremental form of each package's typecheck (`tsc --noEmit --incremental`, `tsc -b`, `cargo check`, `mypy` with its cache), and roughly how long a cold run takes. Every task's speed depends on these commands, so time them. Never record a watch-mode command; on `refresh`, replace any the profile has with its incremental form.
- **Runner** ([lanes.md](../jod-engineering/references/lanes.md)): `orca` when `ORCA_CLI_COMMAND` is set or `orca` is on the PATH (also note the agent CLIs it can start: `orca agent installed`, and whether the repo has an `orca.yaml` setup script); else `subagents` when this tool can start subagents; else `inline`. Also the **worktree setup** a new lane needs: the env files to copy (untracked `.env*`) and the install command (offline from the shared cache where the package manager supports it: pnpm and bun share one store; npm copies everything per worktree, so say that installs cost more there).
- **Machine budget** ([processes.md](../jod-engineering/references/processes.md)): the number of cores, and the worker flag of each test runner, so the full-tests command uses about half of them (`--maxWorkers=50%`, `pytest -n <half>`). Record `Parallel tasks: 2` unless the machine is clearly larger. On `refresh`, add the cap to full-test commands that lack one.
- **Hands-off:** generated code, vendored UI primitives.
- **High-risk areas:** auth, permissions, payments or billing, money or stock, personal data, webhooks, crypto, outbound fetches.
- **Maturity signals:**
  - commit count and age (`git log --oneline | wc -l`, the first commit date);
  - the amount of source code;
  - test count;
  - conventions docs;
  - how consistent the patterns are.

## 2. Show what you found
Before asking anything, give a short summary (≤12 lines):
- the stack;
- the layers;
- the verify commands;
- the release flow;
- the risky areas;
- the maturity you read from the signals.

The user's answers should react to this, not start from a blank page.

## 3. Ask how they want to work
Ask the user: one round of up to 4 questions.
- Every option comes from what you saw (their stack, their patterns), and the recommended option goes first.
- Skip any question the repo already answers clearly.

**How Jod should behave.**
- **Mode** (recommend from the maturity signals):
  - `established`: the patterns are settled; follow them strictly, and treat any new pattern or dependency as the user's decision.
  - `growing`: follow existing patterns. Improvements are allowed as their own planned step.
  - `new`: few patterns exist yet. Choose the standard, boring option for this stack and ask when the choice matters.
- **Branches:** Jod's flow is fixed: work on `development`, side branches merge into `development`, and only `/jod:ship` merges `development` into `main`. No PRs. Ask only if the repo uses other names (`dev`, `master`), or if `development` doesn't exist yet (offer to create it from `main`).
- **Production:** confirm how production runs, how to start the built output directly and smoke-test it locally (start command, health URL, one key request; jod never uses Docker for this), and, when pushing `main` deploys, the live URL to check afterwards (read-only).
- **Safety:**
  - may Claude start dev servers?
  - is the local database shared or production (then read-only)?
  - does pushing `main` deploy (then confirm the timing first)?
- **Rigor:**
  - **Plan approval:** always / fast path for small changes (recommended) / only for multi-step work. Risky plans always wait.
  - **Auto task:** write `on` without asking, and mention it in the report: a plain request for a code change starts `/jod:task`, which then asks before landing. `off` turns it off.
  - **Landing:** `auto` (recommended): small and normal work lands and pushes to `development` by itself, risky work waits for a yes; or `always ask`. If pushing `development` deploys anywhere, say so here.
  - **Tests:** test-first where it pays (recommended) / tests after, in the same change / only for logic and bugs.
- **Lanes:** how many tasks may build at once (`Parallel tasks`; recommend 2).
- **Orca setup** (runner `orca` only): offer to write `orca.yaml` ([runner-orca.md](../jod-engineering/references/runner-orca.md) "`orca.yaml`"): the setup script (env files, install), the archive script (what to stop per worktree), and whether to share `node_modules` into lanes instead of installing in each (recommended when lanes rarely change dependencies). Show the file; write it only on a yes.


## 4. Write `.claude/jod.md`
Start from [assets/template.md](assets/template.md).
- **Put in:** the facts from step 1 and the answers from step 3.
- **Keep it minimal, for good:** under 100 lines, only what's necessary (the template is about 30; a big monorepo may use more rows, never more sections). Don't add sections, and don't ask for more; no other command edits it (bar that one line), and `refresh` rewrites in place, never appends. Every line is something Claude couldn't guess; link to docs instead of copying them.

With `refresh`:
- Read the existing profile first and keep what the user wrote. Update only what the repo shows has changed.
- Re-ask only the questions whose answer may have changed. For example, the Mode may move from `new` to `growing` as the codebase grows.
- **Upgrade a 1.x profile** to what this version reads, keeping the user's values:
  - add `Landing: auto`, `Auto task: on`, `Runner`, `Parallel tasks: 2` and the worktree setup line; drop sections this version no longer writes (Agents, Architecture, Conventions, Reference implementations, Cleanup, Gotchas, Parallel sessions), keeping any the user wrote only if they ask;
  - add the `Live` and `Not checked locally` lines under Production;
  - take Docker out of the release check: replace a `start` that is a Docker command with the command the image runs (the Dockerfile's `CMD`/`ENTRYPOINT`), and remove `docker compose … up`, `build`, `exec` or `down` and `jod-ship-check` from the Runtime, Health and smoke, and Full gate lines. Keep how production runs, the health URLs, the smoke steps and any warning such as "never Atlas". These lines came from jod, so they don't count as the user's own; list each one in the summary;
  - replace watch-mode typecheck commands with their one-shot form, and cap full-test commands at half the cores;
  - update references to the old command names: `setup` is now `/jod:init`, `commit` is now `/jod:land`, and `/jod:task test` and `check` are land's test and check phases;
  - existing plans in `.claude/plans/` with no lane header: list them, and for each offer one of two, recommending the first when it has ticked steps or matching uncommitted changes in the checkout:
    - **land it in place:** no header; its work stays in the checkout for `/jod:land`;
    - **make it a lane:** only for a plan with no work done yet. Rename `fix-<slug>.md` to `<slug>.md`, and add the header with `kind` (`fix` for fix plans), `branch: jod/<type>/<slug>`, `base: development`, `status: planned`, and `fence` from the files the plan names;
  - suggest `.claude/worktrees/` for `.gitignore`, and, with Orca, offer `orca.yaml`.
- Show a summary of what changed.

## 5. Report and guards
Report as a profile summary ([reports/init.md](../jod-engineering/references/reports/init.md)):
- **Found:** the stack, the production runtime and the size of the codebase.
- **You chose:** the answers from step 3.
- **To confirm:** the `TODO (confirm)` lines.
- **Guards offered:** see below.
- **Next:** `/jod:task <your first task>`.

Then, if this tool has a permissions or hooks config (Claude Code's is `.claude/settings.json`), offer the hard guards as ready snippets for it; otherwise skip this. Keep the set small: only rules with zero exceptions.
- `permissions.deny` for edits to the Hands-off paths, e.g. `Edit(/apps/web/src/components/ui/**)`;
- deny `Bash(git push --force:*)`, `Bash(git add -A:*)`, `Bash(gh pr create:*)`, and the wrong package managers;
- optionally, ask before edits to the lockfile and manifests, so dependency changes are always deliberate;
- deny dev-server commands if the user runs them.

No hooks that run tests or typechecks on every turn: checks run once, in `/jod:land` ([processes.md](../jod-engineering/references/processes.md)).

Add them only if the user says yes. Also suggest adding `.claude/plans/` and `.claude/worktrees/` to `.gitignore`.

Don't commit the profile; `/jod:land` will. Until then it exists only in the main checkout, so lanes read it from there (their builders get its absolute path), and a quick task treats it as its own, not as someone else's uncommitted work.
