# Phase: done

Goal: the plan is fully built, recorded and handed to `/jod-land`. No test suites here: land runs them.

**A quick task** does steps 3 and 6 only: docs it touches, and a short report (heading, the focused test red → green, noticed, next). No coverage re-search, since it had no impact table.

1. **Every step built:** each one ticked in the plan, and, in a lane, committed on the lane branch (`git log --oneline development..<branch>`). Every listed edge case has a test.
2. **Coverage:** re-run the impact map's searches in the lane's worktree, or in the main checkout for in-place work ([impact.md](../../jod-engineering/references/impact.md) §5). Each row must be done (with evidence), n/a, or left with a reason, and every layer the profile lists must appear. Record the table in the plan, where `/jod-land` reviews against it.
3. **Record it:** if the project already keeps a roadmap, changelog or permissions doc (per the profile), update it in the existing style (never start a new doc for it unless the user asks): what shipped, edge cases, tests added, and what's still open. In a lane, this is part of the last step's commit; in place, leave it uncommitted with the rest.
4. **No profile edits.** Only `/jod-init` writes `.claude/jod.md`. A lesson goes in the report's 'Noticed, not done'; if the same rule was broken twice, propose a hook.
5. **Ready for landing:** set the plan's `status: built`. In a lane, also set its status line to `ready to land` ([lanes.md](../../jod-engineering/references/lanes.md) §7); the builder ends and nothing stays running. In place, leave the work uncommitted in the main checkout.
6. **Report** as a feature summary ([report.md](../../jod-engineering/references/report.md) → `/jod-task` done):
   - **Heading:** what the user now has, plus one sentence, and the lane (`jod/feat/<slug>`, N commits) or "in place".
   - **Coverage:** the impact map as a table of surface → what changed → status (done / n/a / left, and why).
   - **Proof so far:** each focused test, failing first and then passing. Say plainly that the related tests, typecheck, full suites and live check run in `/jod-land`.
   - **Fixed on the way:** bugs found during the task.
   - **Noticed, not done:** things outside scope, worth a later task.
   - **Needs you:** env vars, migrations or backfills to run, vendor settings, deploy timing.
   - **Next:** when no other task or fix is `building` or `planned`, `/jod-land` (tests, reviews, commits and merges the batch); otherwise ask "What would you like to work on next?" and offer another task. Never offer `/jod-ship` unprompted.
