# Phase: review (lanes, in parallel)

Goal: each lane reviewed against its plan by someone who didn't build it. Reviews only read, so they run side by side.

1. **Who:** a fresh reviewer per lane, started the runner's way: an Orca worker ([runner-orca.md](../../jod-engineering/references/runner-orca.md)), a background subagent ([runner-local.md](../../jod-engineering/references/runner-local.md)), or, inline, you reading the diff cold. A specialist when one fits the risk ([agents.md](../../jod-engineering/references/agents.md)). A **quick** lane needs only your own checks ([review.md](../../jod-engineering/references/review.md) §3).
2. **Brief,** self-contained:
   - the lane's worktree and branch, and the absolute paths of its plan and the profile;
   - "review `git diff development...<branch>` against the plan with the jod engineering skill's `references/review.md`: correctness, security, data integrity, missed surfaces, gaps against the plan; style is out of scope";
   - "for each step tagged risky, also question the decision itself" ([doubt.md](doubt.md));
   - "change nothing and run nothing";
   - "return `path:line` · what's wrong · the failure scenario · confidence, or an empty list".
3. **Start** them together, up to `Parallel tasks`, and do the in-place work meanwhile.
4. **Take findings back:** confirm each in the code yourself (confidence 80 or more; older defects are "Noticed, not done"). Real ones are fixed on the lane, by its builder or you, each with a regression test and its own commit. Skip the rest with a reason.
5. **Two rounds of real findings** on one lane: the design is in doubt. Mark it `blocked` with the findings and leave it out.
