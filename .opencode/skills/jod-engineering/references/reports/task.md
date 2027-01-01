# `/jod:task <phase>`: a status line

One line per step, prefixed with the lane's slug and the step (`2/4`), with a short table only when something failed or was found. A builder reports only its focused tests and the commit:
```
✅ invoice-csv-export 1/3 tidy · extracted lib/csv.ts · characterization 4 passed · a1b2c3d
✅ invoice-csv-export 2/3 api · focused 6 passed (red first) · inside the fence · d4e5f6a
⚠️ invoice-csv-export 3/3 web · blocked: the table has no toolbar slot (two options below)
```

# `/jod:task` done: a feature summary

What the user now has, by layer, then the proof:
```markdown
## ✅ CSV export for invoices · built on `jod/feat/invoice-csv-export` (3 commits)
Admins and accountants can export the invoice list as CSV, streamed and capped at 50k rows.

| Surface | What changed | Status |
|---|---|---|
| API | `GET /invoices/export` with the `invoices.export` permission, tenant-scoped | ✅ |
| Web | "Export" button on the invoices table | ✅ |
| SDK / CLI | `invoices.export()` / `invoices export --csv` | ✅ |
| Docs | API reference + SDK page | ✅ |
| Landing | none (searched "export", "CSV") | n/a |

**Proof:** 14 focused tests, each failing first, now passing.
**Fixed on the way:** the export ignored the tenant filter on archived invoices (+ regression test)
**Noticed, not done:** `orders-table.tsx` duplicates the date formatter
**Waiting for you:** it touches permissions. Land it on `development` now? yes/no
```
