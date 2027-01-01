# `/jod:ship`: a release verdict and a runbook

The verdict and gate first; then the steps a human follows after the merge:
```markdown
## ✅ Released to main · `9f8e7d6`
| Gate | Result |
|---|---|
| Tests, typecheck | ✅ api 312 · web 88 (reused from land, `a1b2c3d`) |
| Production builds | ✅ |
| Production check | ✅ built api and web started · healthy in 6 s · 3 smoke requests ok |
| Release review | ✅ 1 found, fixed here with a test (`b2c3d4e`), api re-run: 313 |
| Deploy audit | ⚠️ 1 new env var |

**Not checked:** container image (not built here)
**Before deploy:** set `EXPORT_MAX_ROWS` on the server.
**Live:** ✅ `/health` 200 · `/invoices` 200, on `9f8e7d6`

**Rollback:** redeploy `4c3b2a1`. Nothing one-way.
**Verify in production:** `GET /invoices/export` returns a CSV; a failure shows as a 500 in the api logs.
**Processes:** 0 left running
**Next:** back on `development`
```
