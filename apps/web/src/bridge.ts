import type { Change, Fields } from "./messages";

/** An Excalidraw element, as far as syncing cares. */
export interface Element {
  readonly id: string;
  readonly version: number;
  readonly [field: string]: unknown;
}

/** Per-replica bookkeeping. Each peer keeps its own. */
const LOCAL_ONLY = new Set(["id", "version", "versionNonce", "updated"]);
/** Shapes that are synced. Image bytes travel separately, see `files.ts`. */
const TYPES = new Set([
  "rectangle", "diamond", "ellipse", "arrow", "line", "freedraw", "text", "frame",
  "magicframe", "embeddable", "iframe", "image",
]);

type Encoded = Map<string, string>;

/** JSON with sorted keys: the document does not keep the order of object keys. */
const encode = (value: unknown) =>
  JSON.stringify(value, (_, v) =>
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)))
      : v,
  );

/** Turns editor changes into document writes, and document state back into elements. */
export class Bridge {
  /** What the document holds, as far as this tab knows. Values are JSON. */
  private known = new Map<string, Encoded>();
  private versions = new Map<string, number>();
  private seq = 0;

  /** Wraps writes that did not come from the editor, so snapshots are not mistaken for stale. */
  extra(changes: Change[]): { seq: number; changes: Change[] } {
    return { seq: ++this.seq, changes };
  }

  /** Returns the fields the user changed since the last call. */
  local(elements: readonly Element[]): { seq: number; changes: Change[] } | null {
    const changes: Change[] = [];
    const present = new Set<string>();
    for (const element of elements) {
      present.add(element.id);
      if (!TYPES.has(element.type as string)) continue;
      if (this.versions.get(element.id) === element.version) continue;
      this.versions.set(element.id, element.version);
      const known: Encoded = this.known.get(element.id) ?? new Map();
      const fields: Fields = {};
      for (const [name, value] of Object.entries(element)) {
        if (LOCAL_ONLY.has(name) || value === undefined) continue;
        const json = encode(value);
        if (known.get(name) === json) continue;
        known.set(name, json);
        fields[name] = value;
      }
      this.known.set(element.id, known);
      if (Object.keys(fields).length) changes.push([element.id, fields]);
    }
    // The editor drops shapes too small to see without marking them deleted.
    for (const [id, known] of this.known) {
      if (present.has(id) || known.get("isDeleted") === "true") continue;
      if (Number(known.get("width")) >= 1 || Number(known.get("height")) >= 1) continue;
      known.set("isDeleted", "true");
      changes.push([id, { isDeleted: true }]);
    }
    return changes.length ? { seq: ++this.seq, changes } : null;
  }

  /**
   * Merges a document snapshot into the editor's elements. Returns `null` when
   * nothing differs. Untouched elements keep their identity, so a drag in
   * progress is not interrupted.
   */
  remote(
    seq: number,
    snapshot: Record<string, Fields>,
    current: readonly Element[],
  ): Element[] | null {
    // A snapshot taken before our latest write would undo it on screen.
    if (seq < this.seq) return null;
    const scene = new Map(current.map((element) => [element.id, element]));
    let changed = false;
    for (const [id, fields] of Object.entries(snapshot)) {
      if (!fields || typeof fields !== "object" || !TYPES.has(fields.type as string)) continue;
      const known: Encoded = this.known.get(id) ?? new Map();
      const element = scene.get(id);
      const update: Fields = {};
      for (const [name, value] of Object.entries(fields)) {
        if (LOCAL_ONLY.has(name)) continue;
        const json = encode(value);
        if (element && known.get(name) === json) continue;
        known.set(name, json);
        update[name] = value;
      }
      this.known.set(id, known);
      if (!Object.keys(update).length) continue;
      const version = (element?.version ?? 0) + 1;
      scene.set(id, {
        ...element,
        ...update,
        id,
        version,
        versionNonce: Math.floor(Math.random() * 2 ** 31),
        updated: Date.now(),
      });
      // With local edits still unwritten, leave them for `local` to pick up.
      if (!element || this.versions.get(id) === element.version) this.versions.set(id, version);
      changed = true;
    }
    if (!changed) return null;
    const order = (element: Element) => `${element.index ?? ""} ${element.id}`;
    return [...scene.values()].sort((a, b) => (order(a) < order(b) ? -1 : 1));
  }
}
