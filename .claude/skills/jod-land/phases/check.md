# Phase: check (see it working)

Goal: see the change working in the real app, not just in tests.

**When it runs:** in `/jod-land`, once per lane or for in-place work, covering every step the plan tags user-visible. One lane at a time: never two dev servers for jod at once. Nothing user-visible: skip it and say so.

**Where:** the check must run the lane's code, not the main checkout's.
- **jod may start dev servers** (the profile's Local environment): start the profile's dev command from the lane's worktree, on its usual port, or the next free one if the user's server holds it (Orca: `orca ports` shows what's listening). Register it, check, stop it.
- **The user runs the dev servers:** check right after the lane is merged into `development` in the main checkout (land §4.4), where the user's server now serves the lane's code (after its reload or a restart you ask for). A failure undoes that merge.
- **In-place work:** the main checkout already holds it.

1. **Make sure it's the current build.** Check what's listening on the profile's dev ports. Stale containers or old processes can serve an old build, so tell the user.
   - If nothing is running: start it only if the profile allows that, and register it ([processes.md](../../jod-engineering/references/processes.md) §2); otherwise ask the user to start it.
2. **Exercise the change with the cheapest check that shows it,** as each role the plan names.
   - **API, job or data change:** a real request (`curl`, the API client) or a small script, and read the response. No browser.
   - **CLI or library:** run the real command or a small script against it.
   - **UI change:** the browser, scripted: go straight to the page, do the flow's actions in as few calls as the tool allows (batch them when it can), then read the result, the network requests and console errors once. Capture the key state. Don't explore the app around it; hundreds of single clicks were an hour of a real session.
3. **Verify data when the UI isn't enough.** Use a read-only query. If the profile marks the database as shared or production, never write to it without the user's explicit yes.
4. **Ask first for side effects:** real posts, emails, payments, external webhooks, anything a customer would see.
5. **Clean up** the tabs you opened, and stop every process you started, then confirm it is gone and remove its registry entry ([processes.md](../../jod-engineering/references/processes.md) §2). Report a table of flow / role → ✅ worked, ❌ the exact error, or ⏭️ not checked (why). A bug found here goes back to the lane: fixed in its worktree with a regression test, committed on its branch, then tested and checked again.
