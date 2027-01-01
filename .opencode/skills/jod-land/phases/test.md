# Phase: test

Goal: the touched packages compile and the tests around the change pass, before it is merged.

1. Rebuild shared or generated code whose source changed.
2. Typecheck each touched package, and run the related tests ([verify.md](../../jod-engineering/references/verify.md) "Sizes"). Add e2e only for money, data, permission or concurrency flows, if the project has it.
   - **In-place work whose full suites take under about a minute:** skip this; the gate runs them anyway.
   - Skip anything that already passed on these exact files.
3. **Red:** fix the cause. Change a test only when the task changes that behaviour on purpose, and say so.
4. One status line with counts: `✅ test · api 1078 passed · web 258 passed`.
