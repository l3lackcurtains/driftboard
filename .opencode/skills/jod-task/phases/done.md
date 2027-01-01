# Phase: done

Goal: the plan is fully built and ready to land. No suites here.

**Quick:** update the docs it touches, then go to landing.

1. **Every step is ticked** (and committed, in a lane), and every listed edge case has a test.
2. **Coverage:** run the impact map's searches again ([impact.md](../../jod-engineering/references/impact.md) §5). Each row is done with evidence, n/a, or left with a reason. Record it in the plan.
3. **Docs the project already keeps** (roadmap, changelog, permissions): update them in their style. Never start a new one.
4. **Set `status: built`.** A lane also finishes per [lanes.md](../../jod-engineering/references/lanes.md) §5.
5. **Collect for the report** ([reports/task.md](../../jod-engineering/references/reports/task.md)): what the user now has, coverage, focused tests red then green, bugs fixed on the way, "Noticed, not done", and **Needs you** (env vars, migrations to run, vendor settings). The same mistake made twice: suggest a test, lint rule or hook for it.

Then landing ([SKILL.md](../SKILL.md) §4).
