---
name: jod-init
description: "Create or refresh this repo's Jod profile (.claude/jod.md). Scans the stack and existing patterns, shows what it found, asks how you want to work (mode, workflow, safety, rigor, which patterns are canonical), then writes the profile every Jod skill follows. Works for new, growing and established projects."
---

# /jod-init

Options: from the request (`refresh` = update an existing profile, keeping what the user wrote)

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
  - CI/CD: does pushing `main` deploy?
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
- **Specialist agents** (if the tool can start subagents): the agent types available, read from their descriptions. Map each one that fits to the area it would own (`apps/api → nestjs-developer`, `migrations → postgres-pro`); leave out generic ones. Show the mapping in step 2 so the user can correct it.
- **Cleanup debt:** a rough count of tracker ids or history in comments, commented-out code, TODOs without an owner, and obviously orphaned files. Report it; don't fix it here.
- **Patterns in use.** For each kind of thing (module or endpoint, validation, data access, error handling, list pagination, jobs, forms, tables, data hooks, state, styling, tests), find the best example. Note where the repo does the same thing two different ways, e.g. two form libraries, or two styles of data fetching.
- **High-risk areas:** auth, permissions, payments or billing, money or stock, personal data, webhooks, crypto, outbound fetches.
- **Maturity signals:**
  - commit count and age (`git rev-list --count HEAD`, the first commit date);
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
- the main patterns, with their example files;
- the specialist agents and the area each would own (if any);
- any inconsistencies;
- the risky areas;
- the maturity you read from the signals.

The user's answers should react to this, not start from a blank page.

## 3. Ask how they want to work
Ask the user: at most 2 rounds of up to 4 questions each.
- Every option comes from what you saw (their stack, their patterns), and the recommended option goes first.
- Skip any question the repo already answers clearly.

**Round 1: how Jod should behave.**
- **Mode** (recommend from the maturity signals):
  - `established`: the patterns are settled; follow them strictly, and treat any new pattern or dependency as the user's decision.
  - `growing`: follow existing patterns. Improvements are allowed as their own planned step, and new conventions are recorded once decided.
  - `new`: few patterns exist yet. Choose the standard, boring option for this stack, ask when the choice matters, and record each convention in the profile so later work follows it.
- **Branches:** Jod's flow is fixed: work on `development`, side branches merge into `development`, and only `/jod-ship` merges `development` into `main`. No PRs. Ask only if the repo uses other names (`dev`, `master`), or if `development` doesn't exist yet (offer to create it from `main`).
- **Production:** confirm how production runs and how to smoke-test it locally (health URL, one key request). Ask whether Claude may use a cluster context for server-side dry runs (Kubernetes only).
- **Safety:**
  - may Claude start dev servers?
  - is the local database shared or production (then read-only)?
  - does pushing `main` deploy (then confirm the timing first)?
- **Rigor:**
  - **Plan approval:** always / fast path for small changes (recommended) / only for multi-step work. Once a plan is approved, `/jod-task` runs all its steps without asking again.
  - **Tests:** test-first where it pays (recommended) / tests after, in the same change / only for logic and bugs.
- **Lanes:** how many tasks may build at once (`Parallel tasks`; recommend 2), and, with Orca and more than one agent CLI, which agent builds and which reviews (a reviewer that isn't the builder's model catches more). Optionally a model and effort per role (a cheaper model for builders, a stronger one for reviewers); default: each agent's own.
- **Orca setup** (runner `orca` only): offer to write `orca.yaml` ([runner-orca.md](../jod-engineering/references/runner-orca.md) "`orca.yaml`"): the setup script (env files, install), the archive script (what to stop per worktree), and whether to share `node_modules` into lanes instead of installing in each (recommended when lanes rarely change dependencies). Show the file; write it only on a yes.
- **Cleanup cadence:** every 2 weeks (recommended for active repos) / after each release / only when I ask. It drives the reminder in the task, land and ship reports ([cleanup](../jod-cleanup/SKILL.md) §5). Mention the cleanup debt you found.

**Round 2: patterns.** Ask only when needed:
- **Inconsistencies you found:** which one is canonical? Example: "Forms use two different libraries (A in 12 files, B in 30 files). Which is the current way?" The other one becomes "legacy: don't copy".
- **Mode `new`:** the conventions that matter for this stack and aren't decided yet. Offer the stack's standard choices. Examples: test location (next to the source / `__tests__/`); folder structure (by feature / by type); validation and data-fetching libraries; error-response shape.

## 4. Write `.claude/jod.md`
Start from [assets/template.md](assets/template.md).
- **Put in:** the facts from step 1 and the answers from step 3.
- **Mark inconsistent patterns:** "current" and "legacy: don't copy".
- **Keep it short:** every line is something Claude couldn't guess. Link to existing docs instead of copying them.

With `refresh`:
- Read the existing profile first and keep what the user wrote. Update only what the repo shows has changed.
- Check that each Reference implementation still exists and is still the newest of its kind.
- Re-ask only the questions whose answer may have changed. For example, the Mode may move from `new` to `growing` as the codebase grows.
- **Upgrade a 1.x profile** to what this version reads, keeping the user's values:
  - add `Runner`, `Builder agent` and `Reviewer agent` (detected as in step 1), `Parallel tasks: 2`, and the worktree setup line;
  - replace watch-mode typecheck commands with their one-shot form, and cap full-test commands at half the cores;
  - update references to the old command names: `setup` is now `/jod-init`, `commit` is now `/jod-land`, and `/jod-task test` and `check` are land's test and check phases;
  - existing plans in `.claude/plans/` with no lane header: list them, and for each offer one of two, recommending the first when it has ticked steps or matching uncommitted changes in the checkout:
    - **land it in place:** no header; its work stays in the checkout for `/jod-land`;
    - **make it a lane:** only for a plan with no work done yet. Rename `fix-<slug>.md` to `<slug>.md`, and add the header with `kind` (`fix` for fix plans), `branch: jod/<type>/<slug>`, `base: development`, `status: planned`, and `fence` from the files the plan names;
  - suggest `.claude/worktrees/` for `.gitignore`, and, with Orca, offer `orca.yaml`.
- Show a summary of what changed.

## 5. Report and guards
Report as a profile summary ([report.md](../jod-engineering/references/report.md) → `/jod-init`):
- **Found:** the stack, the production runtime and the size of the codebase.
- **You chose:** the answers from step 3.
- **To confirm:** the `TODO (confirm)` lines.
- **Guards offered:** see below.
- **Next:** `/jod-task <your first task>`.

Then, if this tool has a permissions or hooks config (Claude Code's is `.claude/settings.json`), offer the hard guards as ready snippets for it; otherwise skip this. Keep the set small: only rules with zero exceptions.
- `permissions.deny` for edits to the Hands-off paths, e.g. `Edit(/apps/web/src/components/ui/**)`;
- deny `Bash(git push --force:*)`, `Bash(git add -A:*)`, `Bash(gh pr create:*)`, and the wrong package managers;
- optionally, ask before edits to the lockfile and manifests, so dependency changes are always deliberate;
- deny dev-server commands if the user runs them.

No hooks that run tests or typechecks on every turn: checks run once, in `/jod-land` ([processes.md](../jod-engineering/references/processes.md)).

Add them only if the user says yes. Also suggest adding `.claude/plans/` and `.claude/worktrees/` to `.gitignore`.

Don't commit the profile; `/jod-land` will. Until then it exists only in the main checkout, so lanes read it from there (their builders get its absolute path), and a quick task treats it as its own, not as someone else's uncommitted work.
