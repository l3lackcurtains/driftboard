---
name: jod-task
description: "Do a task (feature, improvement, roadmap item) from request to development: plan as much as its risk needs, build it test-first on existing patterns, then land it. Use when the user asks for a code change in a repo that has .claude/jod.md, even if they did not type the command (then pass 'auto' before the request). Not for questions, explanations, reviews, or a follow-up to work already under way. Typed by the user, small and normal tasks land by themselves and risky ones (money, login, permissions, data, public API) wait for a yes; started on its own, it always asks before landing. Also when the user types /jod:task."
---

# /jod:task

Arguments: the user's request

**Started on its own** (`auto` comes first, or the user's message didn't contain the command): they asked for the change, not for jod.
- No `.claude/jod.md`, or it says `Auto task: off`: stop here and do the work the normal way.
- Say it in the path line: `jod task · quick · in place · asks before landing`. If they say they don't want it, carry on without jod.
- **Always ask before landing** (§4), whatever the path.
- Clearly a bug report: read and follow [fix](../jod-fix/SKILL.md) instead (how: §4), with these same rules.

`no-land` = stop once it's built. First word `plan`, `build` or `done`: run only that phase, and don't land. A plan slug (`.claude/plans/<slug>.md`): resume at its first unticked step ([lanes.md](../jod-engineering/references/lanes.md) §6; `kind: fix` builds by [fix](../jod-fix/SKILL.md) §5). A roadmap or issue id: start from its spec. Anything else: the whole text is the task.

## 1. Pick the path
Decide before any edits, and say it in one line: `quick · in place · lands by itself`.

| Path | When | Plan | Review | Landing |
|---|---|---|---|---|
| **quick** | about 3 files, one layer (docs don't count), nothing the user must decide | 3 lines: what, files, check | own checks | by itself |
| **standard** | everything else | full plan, saved; waits for OK when the profile says so | fresh reviewer | by itself |
| **risky** | touches a **risk surface**: schema or migration, public contract, permissions or tenant scoping, money or stock math, auth or secrets, deleting data, or the profile's High-risk list | full plan, always waits for OK | fresh reviewer, and each risky decision questioned | waits for your yes |

- **Move up** the moment it grows: a 4th file, a second layer, a risk surface. Say so, and write the plan that path needs. Never move down. Unsure: take the higher one.
- The profile's `Landing: always ask` makes every path wait before landing.

**Where:**
- **One task:** in place on `development`, in the main checkout (the user's working folder), however large. No branch, no commits until it lands.
- **Several tasks in one request:** one lane each (branch `jod/<type>/<slug>`, own worktree, own builder), up to `Parallel tasks` ([lanes.md](../jod-engineering/references/lanes.md)).
- **Someone else's uncommitted edits in the files you need:** ask before adding to them, or use a lane. Note which files were already changed before you start.

## 2. Start
- Read `.claude/jod.md` (missing: offer `/jod:init`) and the `jod-engineering` skill. Check for leftovers: `sh "<folder of the jod-engineering skill>/scripts/jod.sh" proc list`.
- Be on `development`. From `main`, `git checkout development` carries edits along; if git refuses, ask. It doesn't exist: ask to create it from `main`. Never edit on `main`.

## 3. Plan, build, done
1. [phases/plan.md](phases/plan.md): explore, copy existing patterns, split into steps, get the OK when the path needs it.
2. [phases/build.md](phases/build.md): every step back to back, test first, running only the test being written. Stop only for the drift alarm (`jod-engineering` §2), a real decision, or two failed rounds on one problem; then write a handoff into the plan and resume with a fresh builder, not a third try.
3. [phases/done.md](phases/done.md): coverage, and the plan marked built.

One status line per step: `✅ invoice-csv-export 2/4 · api endpoint · focused 6 passed`. Open each guide when its phase needs it, not up front.

## 4. Land
**How to follow another jod command** (land, fix): open its `SKILL.md` with the file-read tool and do what it says. Don't start it as a skill or command: that is blocked on purpose, because only the user may start it from nothing, and it is no reason to stop or to ask them to type it. Their request, or their yes, is the go-ahead. Run the commands under its Context yourself; `CLAUDE_SKILL_DIR` in it means that file's own folder.

Skip landing with `no-land`, or when only one phase was asked for: report, and end with `Next: /jod:land <slug>`.
- **quick and standard, typed by the user:** go straight on with [land](../jod-land/SKILL.md), scope "one change", for what this task built. Don't ask.
- **risky, `Landing: always ask`, or started on its own:** show the done report, then ask **'`<title>` is built. Land it on `development` now (review, full tests, commit, push)? yes/no'** and wait. Risky: say what it touches. On yes, land it right then, in the same turn. On no, leave it as built.
- **Several tasks:** wait for all builders, land the lanes that don't need a yes, then ask once about the others, by name.

Finish with one report: what the user now has ([reports/task.md](../jod-engineering/references/reports/task.md)), then the land result in a line or two with its counts, then land's closing line. Releasing is the user's call: never run `/jod:ship` from here.

## Current state
- Branch: run `git branch --show-current`
- Uncommitted: run `git status --short | head -20 || true`
- Lanes: run `git branch --list 'jod/*' 2>/dev/null || true`
- Profile: run `test -f .claude/jod.md && echo "found" || echo "MISSING: offer /jod:init"`
