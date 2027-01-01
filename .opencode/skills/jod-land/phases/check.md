# Phase: check (see it working)

Goal: see the change working in the real app. For steps a user sees; otherwise skip it and say so. One lane at a time.

**Where:** the app must run the changed code.
- **The profile lets jod start dev servers:** start it from the lane's worktree (or the main checkout for in-place work) on a free port.
- **The user runs the dev server:** in-place work is already in it; a lane is checked right after its merge.

1. **Make sure it's the current build.** Old processes and containers can serve old code. If you start something, register it first and stop it after ([processes.md](../../jod-engineering/references/processes.md)).
2. **Use the cheapest check that shows it,** as each role the plan names:
   - API, job or data: one real request or small script, and read the response;
   - CLI or library: run the real command;
   - UI: go straight to the page, do the flow in as few calls as possible, and read the result, network and console once. Don't explore around it.
3. **Data:** read-only queries. Never write to a shared or production database without a yes.
4. **Ask before side effects:** real emails, posts, payments, webhooks.
5. **Clean up** tabs and processes, then report each flow and role: ✅, ❌ with the exact error, or ⏭️ with why. A bug goes back to be fixed with a regression test.
