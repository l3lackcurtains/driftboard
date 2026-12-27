# How jod reports

Each command reports in the shape that fits its job: a bug fix reads like an incident note, a release like release notes with a runbook, a land like a land log. A few basics are shared.

## Shared basics
- **Outcome first.** The first line says whether it worked: `✅` done · `⚠️` done, but something needs the user · `⛔` blocked or failed. The rest supports it.
- **Exact facts:** counts as numbers (`312 passed`, not "all tests pass"), files as `path:line`, commits as `` `abc1234` subject``.
- **Tables** only where items compare across the same columns (checks, findings, commits). Short bullets everywhere else. Leave out empty sections; never write "None".
- **Short:** say what was done and what it means. Don't restate the plan or narrate the steps.
- **Processes:** a command that started a dev server, container or production-like run adds `Processes: 0 left running` before `Next:`, or names each one still up, why, and the command that stops it ([processes.md](processes.md) §2).
- **Noticed, not done:** one line per item with a `path:line` where possible, ending with `tracked as <issue>` or `not filed` so the handoff is visible.
- **End with one `Next:`** line: the single command or decision that comes next.
- **Next follows the work, not a habit.** Encourage another task. After a task, `Next:` is `/jod-land` only when its work is built and no other task or fix is still building or planned; otherwise ask "What would you like to work on next?". After a land, ask "What would you like to work on next?" and wait. Never offer `/jod-ship` unprompted: the user decides when to release. Keep the commits on `development` as a fact in the report, not a prompt to ship.

## Per command

### `/jod-task <phase>`: a status line
One line per step, prefixed with the lane's slug and the step (`2/4`), with a short table only when something failed or was found. A builder reports only its focused tests and the commit:
```
✅ invoice-csv-export 1/3 tidy · extracted lib/csv.ts · characterization 4 passed · a1b2c3d
✅ invoice-csv-export 2/3 api · focused 6 passed (red first) · inside the fence · d4e5f6a
⚠️ invoice-csv-export 3/3 web · blocked: the table has no toolbar slot (two options below)
```

### `/jod-task` done: a feature summary
What the user now has, by layer, then the proof:
```markdown
## ✅ CSV export for invoices · built on `jod/feat/invoice-csv-export` (3 commits)
Admins and accountants can export the invoice list as CSV, streamed and capped at 50k rows.

| Surface | What changed | Status |
|---|---|---|
| API | `GET /invoices/export` with the `invoices.export` permission, tenant-scoped | ✅ |
| Web | "Export" button on the invoices table | ✅ |
| SDK / CLI | `invoices.export()` / `invoices export --csv` | ✅ |
| Docs | API reference + SDK page | ✅ |
| Landing | none (searched "export", "CSV") | n/a |

**Proof so far:** 14 focused tests, each failing first, now passing. Related tests, typecheck, full suites and the live check run in `/jod-land`.
**Fixed on the way:** the export ignored the tenant filter on archived invoices (+ regression test)
**Noticed, not done:** `orders-table.tsx` duplicates the date formatter
**Next:** `/jod-land`
```

### `/jod-cleanup`: a cleanup log
What left the codebase, what stayed and why, and the proof nothing changed:
```markdown
## ✅ Cleanup: apps/api (comments, unused code)
−1,240 lines across 86 files; behaviour unchanged.

| Kind | Removed | Kept |
|---|---|---|
| Comments | 212 tracker ids reworded to the why, 31 commented-out blocks | 4 TODOs with an owner |
| Unused code | 18 exports, 3 components | `legacyExport()`: public route (needs you) |
| Files | 6 | `scripts/backfill-x.ts`: still to run in production |

**Proof:** api 1,498 → 1,481 passed (17 tests of removed code) · tsc ok · web build ok
**Landed:** cleanup lands itself, so the land log follows (one commit per kind)
```

### `/jod-hotfix`: a hotfix note
```markdown
## ✅ Hotfixed: checkout total negative with a 10% coupon · merged to `main` as `a1b2c3d`
**Cause:** the discount was applied twice on carts with one item (`cart.ts:88`). **Fix:** 3 lines + a regression test that failed first.

| Check | Result |
|---|---|
| Review (fresh reviewer) | no findings |
| Deploy audit | no env, data or dependency change |
| Gate on the hotfix branch | api 1,498 passed · tsc ok · build ok |
| Production check | started as production does, smoke ok |

**Development:** `main` merged in, 212 tests green, pushed (`e4f5a6b`).
**Rollback:** `git revert -m 1 a1b2c3d`, push, then merge `main` into `development`.
**Verify in production:** a 10% coupon on a one-item cart totals below the cart price, never negative.
**Next:** deploy.
```

### `/jod-fix`: an incident note
A story in order, so the cause is clear:
```markdown
## ✅ Fixed: Bluesky comments missing from the inbox
**Symptom:** replies on older posts never appeared.
**Cause:** sync only fetched posts from the last 7 days (`comments.service.ts:212`).
**Fix:** sync walks every post with comments enabled, paged · `jod/fix/bluesky-old-replies` (2 commits)
**Same bug elsewhere:** Threads sync had the same window, fixed. Mastodon is fine (it uses notifications).
**Proof so far:** regression test fails without the fix and passes with it; red again with the fix reverted. Suites and the live re-check run in `/jod-land`.
**Next:** `/jod-land`
```

### `/jod-land`: a land log
Short. One row per lane; the checks are the proof:
```markdown
## ✅ Landed 2 lanes on development · pushed
| Lane | Commits | Review | Checks | Live |
|---|---|---|---|---|
| `jod/feat/invoice-csv-export` | 3 + 1 fix | 1 fixed, 0 open | api 312 · web 88 · tsc ok | admin ✅ · viewer 403 ✅ |
| `jod/fix/bluesky-old-replies` | 2 | 0 | api 1,095 | 3 missing replies appear ✅ |

**Full gate after merging:** api 1,097 passed · web 88 passed · builds ok
**Fix · Bluesky comments missing:** sync only fetched the last 7 days (`comments.service.ts:212`); now walks every post, paged. Threads had the same bug, fixed.
**Not landed:** `jod/feat/bulk-archive` (building, step 2/4)
**Processes:** 0 left running
**On development:** 7 commits since `main` (a fact, not a prompt to release)
**Next:** What would you like to work on next?
```

### `/jod-status`: a lane board
One line of totals, the lanes, then what needs the user:
```markdown
## 3 lanes · 1 ready to land · 1 needs you
| Lane | Kind | Status | Steps | Ahead | Builder | Comment |
|---|---|---|---|---|---|---|
| `jod/feat/invoice-csv-export` | task | built | 3/3 | 3 | exited | ready to land |
| `jod/fix/bluesky-old-replies` | fix | blocked | 1/2 | 1 | exited | waiting: which window? |
| `jod/feat/bulk-archive` | task | building | 2/4 | 2 | live | step 2/4 built |

**Needs you:** bluesky-old-replies asks whether to walk all posts or the last 90 days (recommends all) · `jod/spike/csv` has no plan: drop it?
**Machine:** 0 left running · heavy-run lock free
**Next:** `/jod-land` (lands invoice-csv-export)
```

### `/jod-ship`: a release verdict and a runbook
The verdict and gate first; then the steps a human follows after the merge:
```markdown
## ✅ Released to main · `9f8e7d6`
| Gate | Result |
|---|---|
| Tests | ✅ api 312 · web 88 |
| Production builds | ✅ |
| Production check (Docker Compose) | ✅ healthy in 40 s · 3 smoke requests ok · clean shutdown |
| Deploy audit | ⚠️ 1 new env var |

**After deploy**
1. Set `EXPORT_MAX_ROWS` on the server.
2. Deploy api and web together.

**Rollback:** redeploy `4c3b2a1`. Nothing one-way.
**Verify in production:** `GET /invoices/export` returns a CSV; a failure shows as a 500 in the api logs.
**Next:** deploy · back on `development`
```

### `/jod-init`: a profile summary
What jod learned, what you decided, and what's left to confirm:
```markdown
## ✅ Profile written · `.claude/jod.md`
**Found:** pnpm monorepo (api: NestJS, web: Next.js) · Docker Compose in production · 1,200 commits
**You chose:** mode `growing` · fast path for small changes · test-first where it pays
**To confirm:** 2 lines marked `TODO (confirm)` (the staging URL, the queue dashboard)
**Guards offered:** 3 deny rules, in the snippet below
**Next:** `/jod-task <your first task>`
```

## When blocked (any command)
Make the blocker unmissable, and offer a way forward:
```markdown
## ⛔ /jod-ship blocked · production check failed
`api` exited on start: `Missing required env var REDIS_URL`

**Options**
1. Add `REDIS_URL` to `.env.production.example` and re-run (recommended).
2. Release anyway: you accept the risk explicitly.

**Next:** option 1
```
