# `/jod:status`: a lane board

One line of totals, the lanes, then what needs the user:
```markdown
## 3 lanes · 1 ready to land · 1 needs you
| Lane | Kind | Status | Steps | Ahead | Builder | Comment |
|---|---|---|---|---|---|---|
| `jod/feat/invoice-csv-export` | task | built | 3/3 | 3 | exited | ready to land |
| `jod/fix/bluesky-old-replies` | fix | blocked | 1/2 | 1 | exited | waiting: which window? |
| `jod/feat/bulk-archive` | task | building | 2/4 | 2 | live | step 2/4 built |

**Needs you:** bluesky-old-replies asks whether to walk all posts or the last 90 days (recommends all) · `jod/spike/csv` has no plan: drop it?
**Machine:** 0 left running · heavy-run lock free
**Next:** `/jod:land` (lands invoice-csv-export)
```
