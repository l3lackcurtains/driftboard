import type { Change, Shape } from "./messages";

type Send = (seq: number, changes: Change[]) => void;

/**
 * The UI's copy of the board. Writes carry only the fields the user changed,
 * so concurrent edits to other fields survive.
 */
export class Doc {
  shapes = new Map<string, Shape>();
  private seq = 0;
  /** Previous values of each local write, newest last. */
  private history: Change[] = [];

  constructor(private send: Send) {}

  change(id: string, fields: Partial<Shape>, undoable = true) {
    const before = this.shapes.get(id);
    if (undoable) {
      const inverse: Partial<Shape> = before
        ? Object.fromEntries(Object.keys(fields).map((k) => [k, before[k as keyof Shape]]))
        : { isDeleted: true };
      this.history.push([id, inverse]);
    }
    this.write(id, fields);
  }

  /** Reverts this user's latest write only. */
  undo(): boolean {
    const last = this.history.pop();
    if (last) this.write(...last);
    return last !== undefined;
  }

  /** Returns false for a snapshot older than writes already sent. */
  receive(seq: number, shapes: Record<string, Shape>): boolean {
    if (seq < this.seq) return false;
    this.shapes = new Map(Object.entries(shapes));
    return true;
  }

  /** Visible shapes, bottom first. */
  visible(): [string, Shape][] {
    const order = ([id, s]: [string, Shape]) => `${s.index}\u0000${id}`;
    return [...this.shapes]
      .filter(([, s]) => !s.isDeleted)
      .sort((a, b) => (order(a) < order(b) ? -1 : 1));
  }

  private write(id: string, fields: Partial<Shape>) {
    this.shapes.set(id, { ...this.shapes.get(id), ...fields } as Shape);
    this.send(++this.seq, [[id, fields]]);
  }
}
