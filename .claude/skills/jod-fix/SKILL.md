---
name: jod-fix
description: "Fix a bug properly. Reproduce it, trace the root cause backward, search for the same bug elsewhere, then build the fix like a task: in place on `development` for a single fix (never on `main`), on its own branch only when several fixes arrive together. A regression test fails first, then the fix, then a revert check. Testing, review and merging happen in /jod-land."
---

# /jod-fix

Bug report: the user's description

A fix runs like [`/jod-task`](../jod-task/SKILL.md): the same work-mode decision (one fix in place; a batch of fixes in lanes), sizing, runners, builders and hand-over to `/jod-land`. Only the front is different: instead of planning a feature, it proves the bug and its cause. The full branch map, with who commits where, is in [branches.md](../jod-engineering/references/branches.md). **No fix before the root cause is shown with evidence.**

Read `.claude/jod.md` (the profile), the `jod-engineering` skill, and [verify.md](../jod-engineering/references/verify.md); sweep leftover processes ([processes.md](../jod-engineering/references/processes.md) §3). Fixes follow the surrounding code's patterns ([patterns.md](../jod-engineering/references/patterns.md)): no new style or helper when one already exists. A plan slug (`.claude/plans/<slug>.md` with `kind: fix` exists): resume its work from §5 ([lanes.md](../jod-engineering/references/lanes.md) §8): in its lane if it has a branch, in place if not.

## 1. Reproduce
Diagnosis runs on `development` in the main checkout and leaves it exactly as found (`jod-engineering` §2, "Git while working"): temporary logging is reverted, bisects run in a temporary worktree. Pick the cheapest way that shows the bug, and record exactly what you saw:
- **a failing test** (preferred, since it becomes the regression test);
- **the running app,** as the role that hit the bug (check it's the current build; see [check.md](../jod-land/phases/check.md); anything you start gets registered and stopped: [processes.md](../jod-engineering/references/processes.md) §2);
- **a read-only data query** (respect the profile's database rules);
- **the pasted log** (quote the exact line).

A screenshot path: Read the image. Rule out environment problems first: a misconfigured database, an unseeded test DB, stale containers or wrong env vars. If it can't be reproduced, say so and ask for the missing detail; don't fix blind.

## 2. Root cause
- **Trace backward.** Find the line that produces the bad value, then ask who called it and with what, one level at a time, until you reach where the bad value first appears. Fix it there, not where it shows.
- **It used to work?** Find a good commit and bisect before tracing: `git bisect start <bad> <good>`, then `git bisect run <focused test or script>`, then `git bisect reset` (in a temporary worktree: `git worktree add <tmp> HEAD`, removed afterwards). The first bad commit usually names the cause. Skip it when there's no known-good point or the check can't be scripted.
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

## 4. Size and plan
Decide the work mode like a task ([task](../jod-task/SKILL.md) "Decide the work mode"): **one fix works in place on `development`** (no lane branch, no builder, uncommitted; never on `main`); **several fixes given together get a lane each**, `jod/fix/<slug>`. Then size for plan depth, counting the occurrences: **quick** (about 3 files, one layer, no risk surface) uses a 3-line plan (cause, files, the regression test); anything else is **standard** and uses the full plan below.
- **Standard:** write `.claude/plans/<slug>.md` in the main checkout: `kind: fix`, `status: planned`, the fence = the files of the fix and of every occurrence; add `branch: jod/fix/<slug>` only for a batch lane ([lanes.md](../jod-engineering/references/lanes.md) §3). Then: symptom, reproduction, cause with evidence, the fix, the occurrences, the regression tests, the live check for `/jod-land`. For a batch, run the overlap check (lanes.md §4.1). Show it and wait for OK when the profile's "Plan approval" says to.

## 5. Regression test, then fix
In the lane's worktree by the lane's builder for a batch fix ([lanes.md](../jod-engineering/references/lanes.md) §4–§5, the runner's way), or in place on `development` for a single fix:
1. Write the regression test and run it **before** the fix, alone, with the focused test command. It must fail with the bug's symptom, not with a setup or import error.
2. Fix the cause, not the symptom, with the smallest change. A fix deep in one domain may go to the specialist agent, briefed with the failing test and the cause ([agents.md](../jod-engineering/references/agents.md) §3). No refactor or redesign in a bug fix; propose it separately. See the test pass.
3. **Revert check:** undo the fix once and confirm the test goes red again; restore it.
4. Fix each occurrence from §3 the same way, each with its test.
5. In a lane, commit: the fix and its test together, each occurrence group as its own commit, in the repo's style (`fix(scope): …`). Run the build checkpoint (drift alarm) before each commit.
6. **Two failed fixes:** stop. Write what you tried and learned into the plan, set `status: blocked`, and question the design with the user. A fix in place: save it as a plan now, put your `git diff` of the files you changed into its handoff notes, and restore those files, so `/jod-land` doesn't pick up a broken attempt.

These focused runs, the reproduction and the revert check are the only test runs in a fix: the related tests, typecheck, full suites and live check run in `/jod-land`.

## 6. Report
Set the plan's `status: built` (for a lane, also close it per lanes.md §7), then report as an incident note ([report.md](../jod-engineering/references/report.md) → `/jod-fix`), in this order:
- **Symptom:** what the user saw.
- **Cause:** one line, with `path:line`.
- **Fix:** what changed, and where (the lane `jod/fix/<slug>` with its commits, or in place).
- **Same bug elsewhere:** what was fixed, and what was left (with why).
- **Proof so far:** the regression test failing without the fix and passing with it, and the revert check. The suites and the live re-check follow in `/jod-land`.
- **Needs you:** anything outside code (a data fix, reconnecting an account, a setting).
- **Learn:** if the bug came from a rule the code doesn't show, propose one Gotchas line for the profile (or a hook, if the same rule was broken before). Apply it only on the user's yes.
- **Next:** `/jod-land`.
