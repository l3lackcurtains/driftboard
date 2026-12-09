# Processes

jod runs on the user's own machine, next to their editor, browser and other agents. A process it leaves running costs them CPU, memory and battery until they notice. So jod starts few processes, runs one heavy job at a time per repo, and stops everything it starts.

## 1. What never runs
- **Watchers:** `tsc --watch`, `cargo watch`, `nodemon`, `vite`/`webpack --watch`, a test runner's watch mode (`jest --watch`, `vitest` without `run`). They outlive the step and the session, stack up across sessions and worktrees, and recompile on every save, checkout and install. Run the one-shot form instead ([verify.md](verify.md) "Typecheck fast"). If the profile lists a watch command, use its one-shot form and propose fixing the profile.
- **Background commands with no end:** a background command must finish on its own, with a timeout. The only long-running processes jod starts are the ones in §2.

## 2. What may run, and must be stopped
Only these, and only for as long as the check that needs them:
- a dev server for a live check, when the profile allows jod to start one;
- a production-like run in `/jod-ship` (a process, Compose stack or local cluster);
- containers or emulators a check needs.

For each one:
1. **Register it** before moving on: add an entry to `~/.jod/processes.json` (create the folder and an empty `[]` if missing). It lives in the home folder so every repo, worktree and session on the machine sees the same list.
   ```json
   { "what": "api dev server", "repo": "<repo path>", "worktree": "<path>", "by": "/jod-land", "started": "<ISO time>",
     "check": "curl -sf http://localhost:3000/health", "stop": "<command that stops it>" }
   ```
   `stop` is what actually works for that process: `docker compose -p <project> down`, `kill <pid>` (POSIX), `Stop-Process -Id <pid>` (Windows), or a stop by port (`lsof -ti :3000 | xargs kill`; Windows: `Get-NetTCPConnection -LocalPort 3000 -State Listen | % { Stop-Process -Id $_.OwningProcess }`). Prefer a project name or port over a pid: a pid from a background shell is often the shell's, not the server's.
2. **Stop it in the same command** that started it, before the report: run `stop`, run `check` to confirm it's gone, and remove the entry.
3. **Report it:** every jod report ends with `Processes: 0 left running`, or names each one still up and why (the user asked to keep it, or `stop` failed: give the command to run).

## 3. Sweep at the start
Every jod command starts by reading `~/.jod/processes.json`. For each entry:
- `check` fails: it's gone; remove the entry.
- `check` passes and it isn't from this session: list it ("api dev server, started by /jod-land 3 h ago in `<worktree>`") and ask whether to stop it. Don't stop another session's process without a yes.

## 4. One heavy run per repo at a time
Heavy runs are: full test suites, the full gate, production builds, container image builds, e2e suites. Two at once in the same repo (another session or worktree) make both slower and can fight over the same files. Other repos may run at the same time; each run still keeps its half-core cap (§5).
- **Take the lock:** from the repo root, `common=$(git rev-parse --git-common-dir); mkdir -p "$common/jod"; mkdir "$common/jod/heavy.lock"` (PowerShell: `$common = git rev-parse --git-common-dir; New-Item -ItemType Directory -Force "$common/jod" | Out-Null; New-Item -ItemType Directory "$common/jod/heavy.lock"`). The common git dir makes every worktree of this repo share one lock, while other repos get their own. Creating a folder is atomic on every OS, so only one session per repo gets it. Write `owner` inside: the command, the repo, the time. A long run (the ship gate) rewrites `owner` with a fresh time before each step.
- **Lock taken:** read its `owner`. If its time is younger than about an hour (the holder refreshes it as it goes), don't start a second heavy run in this repo: do the light work that's left first, then try again; if it's still taken, say what holds it and ask the user whether to wait or go ahead. Never wait in a sleep or polling loop. Older than that, or its owner says it finished: it's stale; remove it and take it.
- **Release it** as soon as the run ends, pass or fail: `rm -rf "$(git rev-parse --git-common-dir)/jod/heavy.lock"` (PowerShell: `Remove-Item -Recurse -Force "$(git rev-parse --git-common-dir)/jod/heavy.lock"`). Leave other repos' locks alone.
- Focused and related test runs, one-shot typechecks and lint of changed files are not heavy and don't take the lock.

## 5. Use half the machine
- **Test runners:** cap workers at about half the cores: `jest --maxWorkers=50%`, `vitest run --maxWorkers=50%`, `pytest -n <half the cores>` with xdist, `go test -p <half>`, `cargo test -j <half>`. The profile's commands carry the cap; a command without one gets it added for the run.
- **Builds:** let them use the machine's default parallelism, one build at a time (the lock).
- **Agents:** run at most the profile's `Parallel tasks` agent sessions or subagents that edit or run code at once (default 2). Read-only research may go wider.
