# `/jod:land`: a land log

Short. One row per lane; the checks are the proof:
```markdown
## ✅ Landed 2 lanes on development · pushed
| Lane | Commits | Review | Checks | Live |
|---|---|---|---|---|
| `jod/feat/invoice-csv-export` | 3 + 1 fix | 1 fixed, 0 open | api 312 · web 88 · tsc ok | admin ✅ · viewer 403 ✅ |
| `jod/fix/bluesky-old-replies` | 2 | 0 | api 1,095 | 3 missing replies appear ✅ |

**Full gate after merging:** api 1,097 passed · web 88 passed · builds ok
**Fix · Bluesky comments missing:** sync only fetched the last 7 days (`comments.service.ts:212`); now walks every post, paged. Threads had the same bug, fixed.
**Not landed:** `jod/feat/bulk-archive` (building, step 2/4)
**Processes:** 0 left running
**Ready to ship:** 4 changes, the oldest 2 days. Run `/jod:ship` when you want them live.
```
