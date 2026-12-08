# Data model

Implemented in `packages/core`.

```mermaid
classDiagram
  class Root { elements: Map }
  class Shape {
    id (map key)
    type: rect | ellipse | arrow | draw | text
    x, y, width, height: number
    color: string
    index: string
    isDeleted: bool
    text: Text
    points: bytes (JSON)
  }
  Root "1" --> "*" Shape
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

- History grows with every change. Shapes are written once, on pointer release; text on each key.
- Text typed in the same box at the same instant as a remote edit can lose the remote characters,
  because the editor sends its whole string.
- `index` is the creation time, so equal values are possible; shapes sort by `(index, id)`. There
  is no reordering yet.
- The format is not yet stable and has no migration path.
