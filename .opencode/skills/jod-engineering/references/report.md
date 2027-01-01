# How jod reports

Each command has its own shape in [reports/](reports/); read only the one you need. Shared:

- **Outcome first:** `✅` done · `⚠️` done, but something needs the user · `⛔` blocked or failed.
- **Exact facts:** counts as numbers, files as `path:line`, commits as `` `abc1234` subject``.
- **Tables** only where items share columns. Leave out empty sections.
- **Short:** what was done and what it means, not the plan or the steps again.
- **Processes:** `0 left running`, if the command started any.
- **Noticed, not done:** one line each, with `path:line`, and whether it is filed.
- **One `Next:` line.** After a land, suggest `/jod:ship` only when `jod.sh waiting` says so; the user decides when to release.

## When blocked (any command)
Make the blocker unmissable, and offer a way forward:
```markdown
## ⛔ /jod:ship blocked · production check failed
`api` exited on start: `Missing required env var REDIS_URL`

**Options**
1. Add `REDIS_URL` to `.env.production.example` and re-run (recommended).
2. Release anyway: you accept the risk explicitly.

**Next:** option 1
```
