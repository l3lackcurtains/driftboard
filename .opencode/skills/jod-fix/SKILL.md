---
name: jod-fix
description: "Fix a bug properly. Reproduce it, trace the root cause backward, search for the same bug elsewhere, then fix it test-first with a revert check, and land it. Small and normal fixes land by themselves; risky ones (money, login, permissions, data, public API) wait for your yes. Also when the user types /jod:fix."
---

# /jod:fix

Bug report: the user's description

A fix runs like [`/jod:task`](../jod-task/SKILL.md): the same paths (quick, standard, risky), the same place to work, the same landing. Only the front is different: it proves the bug and its cause first. **No fix before the root cause is shown with evidence.**

Start as [task](../jod-task/SKILL.md) §2 says. Match the surrounding code ([patterns.md](../jod-engineering/references/patterns.md)): no new style or helper when one exists. A plan slug with `kind: fix`: resume at §5, in its lane if it has a branch.

## 1. Reproduce
Diagnosis runs on `development` in the main checkout and leaves it exactly as found (`jod-engineering` §2, "Git while working"): temporary logging is reverted, bisects run in a temporary worktree. Pick the cheapest way that shows the bug, and record exactly what you saw:
- **a failing test** (preferred, since it becomes the regression test);
- **the running app,** as the role that hit the bug (check it's the current build; see [check.md](../jod-land/phases/check.md); anything you start is registered and stopped: [processes.md](../jod-engineering/references/processes.md));
- **a read-only data query** (respect the profile's database rules);
- **the pasted log** (quote the exact line).

A screenshot path: Read the image. Rule out environment problems first: a misconfigured database, an unseeded test DB, stale containers or wrong env vars. If it can't be reproduced, say so and ask for the missing detail; don't fix blind.

## 2. Root cause
- **Trace backward.** Find the line that produces the bad value, then ask who called it and with what, one level at a time, until you reach where the bad value first appears. Fix it there, not where it shows.
- **It used to work?** Find a good commit and compare it with `git log` and `git diff <good> <bad>` first. If that doesn't narrow it, bisect: `git bisect start <bad> <good>`, then `git bisect run <focused test or script>`, then `git bisect reset` (in a temporary worktree: `git worktree add <tmp> HEAD`, removed afterwards). The first bad commit usually names the cause. Skip it when there's no known-good point or the check can't be scripted.
- **One hypothesis at a time.** Write it down ("X because Y") and test it with the smallest change or log. Don't stack guesses.
- **Show the evidence:** the line, the data, the query, in one or two sentences. Separate the cause from things that are merely odd.
- **A specialist for the layer** ([agents.md](../jod-engineering/references/agents.md)): when the bug sits in one domain an available agent knows (a query plan, a container that won't start, a native crash, a cluster probe), give it the reproduction, the exact symptom and what you've ruled out, and ask for hypotheses with evidence, not a fix. You confirm the cause yourself.
- **Money or data integrity:** check transaction boundaries, conditional updates, idempotency and rounding.
- **Outside our code** (a vendor revoked a token, an app review is pending): say so plainly and stop at what the code can improve, such as better handling or a notification.

## 3. Hunt the pattern
Before planning, so the fix covers every place at once. If the fix changes a contract (a format, a field, a message, a behaviour), also follow [impact.md](../jod-engineering/references/impact.md) so every consumer gets it.
- **Start narrow:** a search that matches exactly this bug.
- **Widen one element at a time:** other fields, other modules or vendors, null and empty cases, other roles or portals.
- **Search the whole repo,** not just this module. Stop widening when most hits are false positives.
- **List every real occurrence** with `path:line`. Each one is fixed in this fix, or left with a reason.

## 4. Pick the path and plan
Use [task](../jod-task/SKILL.md) §1, counting every occurrence; one fix in place, several fixes given together in a lane each (`jod/fix/<slug>`).
- **Quick:** three lines (cause, files, the regression test).
- **Standard and risky:** save `.claude/plans/<slug>.md` with the header from [lanes.md](../jod-engineering/references/lanes.md) §2 (`kind: fix`; the fence covers every occurrence): symptom, reproduction, cause with evidence, the fix, the occurrences, the tests, the live check. Show it, and wait for OK when the path says so.

## 5. Regression test, then fix
In place, or in the lane by its builder ([lanes.md](../jod-engineering/references/lanes.md) §4):
1. Write the regression test and run it **before** the fix, alone, with the focused test command. It must fail with the bug's symptom, not with a setup or import error.
2. Fix the cause, not the symptom, with the smallest change. A fix deep in one domain may go to the specialist agent, briefed with the failing test and the cause ([agents.md](../jod-engineering/references/agents.md) §3). No refactor or redesign in a bug fix; propose it separately. See the test pass.
3. **Revert check:** undo the fix once and confirm the test goes red again; restore it.
4. Fix each occurrence from §3 the same way, each with its test.
5. In a lane, commit: the fix and its test together, each occurrence group as its own commit, in the repo's style (`fix(scope): …`). Run the build checkpoint (drift alarm) before each commit.
6. **Two failed fixes:** stop. Write what you tried and learned into the plan, set `status: blocked`, and question the design with the user. A fix in place: save it as a plan now, put your `git diff` of the files you changed into its handoff notes, and restore those files, so a later land doesn't pick up a broken attempt.

These focused runs are the only test runs before landing.

## 6. Land and report
Set the plan's `status: built`, then land as [task](../jod-task/SKILL.md) §4 says: quick and standard fixes by themselves, risky ones after a yes, none with `no-land`. Reached from a task that started on its own: always ask first.

Report as an incident note ([reports/fix.md](../jod-engineering/references/reports/fix.md)): symptom, cause with `path:line`, fix, same bug elsewhere, proof (the regression test red without the fix and green with it, then the land counts), anything that **needs you** outside the code, and land's closing line.
