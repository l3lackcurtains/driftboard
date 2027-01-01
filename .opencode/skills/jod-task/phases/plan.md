# Phase: plan

Goal: the right plan for the path ([SKILL.md](../SKILL.md) §1), before any code.

**Quick:** three lines (what, files, how it's checked), then build. Skip the rest, unless the profile's "Plan approval" is `always`.

**Approval:** risky plans always wait for OK. Others follow the profile: `always`, `fast path` (the default: everything but quick waits), or `multi-step work only`.

1. **Understand the ask.** Restate it in one sentence. Ask only what the code can't answer and would change what gets built (policy, pricing, permissions, visible behaviour): at most 3 questions, with a question to the user, each with a recommended option. Decide reversible details yourself and list them under "Decided".
2. **Explore** the code it touches: current behaviour, gaps, bugs on the way.
3. **Study the patterns** ([patterns.md](../../jod-engineering/references/patterns.md)): for each new file, read 2–3 of its closest siblings. List what you'll reuse, and what you'd extract instead of copying. No sibling yet: name the convention you'll set, and why.
4. **Check library APIs** you're unsure of against the installed version now, not while building. Research the web only for product decisions.
5. **Write it, short:**
   - **Size and cut line:** what it's worth (hours, a day, a week), what's in, and **Not doing**. If it won't fit, cut scope. Ship the smallest version a user can use.
   - **Fit:** which existing design it extends. A new dependency or pattern, or a changed boundary, data model or contract, is called out as a decision.
   - **Impact map** ([impact.md](../../jod-engineering/references/impact.md)): every surface → files → change, with the ones that don't apply and why. This is the **scope fence** for the drift alarm.
   - **Steps:** as many as needed, each one verifiable piece that leaves the app working, with its goal, files and check. Don't mix tidying with behaviour. Tidying and data first, then API, UI, docs; the riskiest as early as possible. Tag each: **user-visible** (land checks it live), **risky** (land questions the decision, [doubt.md](../../jod-land/phases/doubt.md)), **built by** a specialist when one fits ([agents.md](../../jod-engineering/references/agents.md)).
   - **Engineering** ([principles.md](../../jod-engineering/references/principles.md)), only what applies: boundaries, indexes and pagination, async work, transactions and idempotency, failure paths, permission and tenant scoping, security, compatibility and backfills.
   - **Patterns to follow:** each new file and the file it's modelled on.
   - **Data and API changes:** fields, schema, endpoints, env vars, migrations.
   - **Tests:** the behaviours, including failure, permission, duplicate and concurrent paths.
   - **Live check:** pages or flows, and as which roles.
   - **Risks,** and anything outside the code.
   - No placeholders: not "handle edge cases", but which ones.
6. **Several tasks:** check overlap with open lanes ([lanes.md](../../jod-engineering/references/lanes.md) §3).
7. **Save it** as `.claude/plans/<slug>.md` in the main checkout, with the header from [lanes.md](../../jod-engineering/references/lanes.md) §2 and the steps as a checklist. Show it, and wait if the path says so. Then every step runs; don't ask how to run them.
