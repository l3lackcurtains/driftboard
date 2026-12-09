# Data model

Implemented in `packages/core`.

```mermaid
classDiagram
  class Root { elements: Map }
  class Element {
    id (map key)
    type: rectangle | diamond | ellipse | arrow | line | freedraw | text | frame
    x, y, width, height, angle, opacity: number
    strokeColor, backgroundColor, index: string
    isDeleted: bool
    text: Text
    points, boundElements: bytes (JSON)
    other Excalidraw fields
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

- History grows with every change. A drag writes every 60 ms, not only on release.
- Text typed in the same box at the same instant as a remote edit can lose the remote characters,
  because the editor sends its whole string.
- `version`, `versionNonce` and `updated` are not synced; each peer keeps its own.
- Image shapes sync. Their bytes do not: the document holds a `file:<fileId>` entry with
  `{type: "file", hash, mime, size}`, where `hash` is the sha256 of the encrypted bytes
  (`iv || AES-256-GCM`, key from HKDF of the board key) stored on Blossom servers. Peers use only
  their own configured servers, never addresses from the document. Peers older than this change
  ignore both.
- The format is not yet stable and has no migration path.
