# Data model

Implemented in `crates/core`.

```mermaid
classDiagram
  class Root { elements: Map }
  class Element {
    id (map key)
    x, y, width, height: scalar
    isDeleted: bool
    index: string
    text, originalText: Text
    points, groupIds, boundElements: bytes (JSON)
  }
  Root "1" --> "*" Element
```

## Merge rules

| Concurrent edit | Result |
|---|---|
| Different fields of one element | Both kept |
| Same scalar field | One value wins, the same on every peer |
| Same text | Character-level merge |
| Same array or object field | One whole value wins; never interleaved |
| Delete and edit | Element stays deleted, edit is retained |

## Rules for writers

- Only changed fields are written. Rewriting equal values creates no change.
- Deletion sets `isDeleted: true`. Map entries are never removed.
- Every replica starts from an identical genesis change (fixed actor, time 0) that creates
  `elements`. Without it, two independently created boards would each make their own map and one
  would hide the other.

## Known limits

- History grows with every change. The bridge must batch drag updates.
- Arrow bindings can reference a deleted element after a merge; the UI repairs them on load
  (`restoreElements`).
- Equal fractional `index` values are possible; sort by `(index, id)`.
- The format is not yet stable and has no migration path.
