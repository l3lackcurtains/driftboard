# Processes

jod runs on the user's own machine, next to their editor, browser and dev app. It starts little, runs one heavy job at a time per repo, and stops what it starts. `jod.sh` is in this skill's `scripts/`.

- **Never a watcher:** no `--watch`, `nodemon`, or test watch mode. Use the one-shot form, and suggest fixing a profile that lists one.
- **Background commands end by themselves,** with a timeout.
- **Only these may keep running, and only while a check needs them:** a dev server for a live check (if the profile allows it), the built release in a production check, an emulator or dev service for a live check.
  1. Register first: `jod.sh proc add 'api dev server' 'curl -sf -m 3 http://localhost:3000/health' '<command that stops it>'` prints an id. Use single quotes, and stop by port rather than pid: `lsof -ti :3000 | xargs kill`; on Windows `powershell -c "Get-NetTCPConnection -LocalPort 3000 -State Listen | % { Stop-Process -Id \$_.OwningProcess }"`.
  2. Start it, use it, then `jod.sh proc stop <id>`, before the report. It confirms the process is gone.
- **At the start of a command:** `jod.sh proc list`. Something from another session: ask before stopping it.
- **Heavy runs** (full suites, production builds, e2e) take the repo's lock: `jod.sh open` does it for the gate; elsewhere use `jod.sh lock "<who>"` and `jod.sh unlock`. Focused and related tests, typecheck and lint don't need it.
- **Half the machine:** cap test workers at about half the cores (`--maxWorkers=50%`, `pytest -n <half>`, `go test -p <half>`). At most `Parallel tasks` agents edit code at once.
- **Report** `Processes: 0 left running`, or what still runs, why, and how to stop it.
