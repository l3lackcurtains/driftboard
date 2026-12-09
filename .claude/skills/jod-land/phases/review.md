# Phase: review (every lane, in parallel)

Goal: each ready lane reviewed against its plan by someone who didn't build it, before any of them is tested. Reviews only read, so they can run side by side; the tests after them can't ([land](../SKILL.md) §4).

## 1. Pick the reviewer
- **Orca** ([runner-orca.md](../../jod-engineering/references/runner-orca.md) § 'Agents in a run'): one fresh worker per lane, on the run's agent — never the builder's session. The profile's `Reviewer agent` overrides. Switching agents costs another signed-in session; do it only when the current one cannot start or sign in, and say why in the report.
- **Subagents** ([runner-local.md](../../jod-engineering/references/runner-local.md)): a fresh read-only subagent per lane; a specialist for the lane's domain when one fits ([agents.md](../../jod-engineering/references/agents.md)).
- **Inline:** you, one lane at a time, reading each diff cold.
- **Never the builder** of that lane, and never you if you built it in this session.

## 2. Brief it
Self-contained, read-only, the same for every runner:
- the lane's worktree, branch, and the absolute path of its plan (main checkout);
- "review `git diff development...<branch>` against the plan, with the jod engineering skill's review guide (`references/review.md`): risk triage, then correctness, security, data integrity, missed surfaces from the impact map, and gaps against the plan; style is out of scope";
- "for each step the plan tags risky, also question its decision" (the doubt pass, [doubt.md](doubt.md));
- "change nothing: no edits, no commits, no test runs beyond reading";
- what to return: findings as `path:line` · what's wrong · the failure scenario · confidence (0–100), and an empty list when there are none.

## 3. Start them
Start a reviewer for every ready lane at once, up to the profile's `Parallel tasks`, and the rest as those finish. With Orca, start the group from one shell command (Orca's `references/parallel-start.md`), then end your turn: Orca wakes you as each reports. With subagents, start them in the background. Meanwhile, do the in-place work ([land](../SKILL.md) §3).

## 4. Take the findings back
- **Keep only findings you'd bet on** (confidence ≥ 80) and **confirm each one in the code yourself** before acting on it ([review.md](../../jod-engineering/references/review.md) §2). Introduced by the lane, or there before? A pre-existing defect is "Noticed, not done".
- **Real ones go back to the lane:** to its builder (Orca: `orchestration send` to the builder's dispatch, which reopens it as a follow-up; subagents: a builder for that lane), or fix them yourself in the lane's worktree. Each fix gets a regression test, run with the focused command, committed on the lane branch as `fix(scope): …`. Lanes' fixes may run in parallel: each lane has its own worktree.
- **Skip the rest** with a one-line reason.
- **Two rounds** of real findings on one lane: the design is in doubt. Set its plan to `status: blocked` with the findings, leave it out of this land, and say so.
- One status line per lane: `review · invoice-csv-export · 1 fixed, 1 skipped (no caller needs retry) · reviewer codex`.
