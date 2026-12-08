import { describe, expect, it } from "vitest";
import { Doc } from "./doc";
import type { Change, Shape } from "./messages";

const shape = (over: Partial<Shape> = {}): Shape => ({
  type: "rect",
  x: 0,
  y: 0,
  width: 10,
  height: 10,
  color: "black",
  index: "a",
  isDeleted: false,
  ...over,
});

function setup() {
  const sent: Change[] = [];
  const doc = new Doc((_, changes) => sent.push(...changes));
  return { doc, sent };
}

describe("Doc", () => {
  it("sends only the changed fields", () => {
    const { doc, sent } = setup();
    doc.change("a", shape());
    doc.change("a", { x: 5 });
    expect(sent.at(-1)).toEqual(["a", { x: 5 }]);
  });

  it("undo restores changed fields and deletes created shapes", () => {
    const { doc, sent } = setup();
    doc.change("a", shape());
    doc.change("a", { x: 5 });
    doc.undo();
    expect(sent.at(-1)).toEqual(["a", { x: 0 }]);
    doc.undo();
    expect(doc.visible()).toEqual([]);
    expect(doc.undo()).toBe(false);
  });

  it("ignores snapshots older than local writes", () => {
    const { doc } = setup();
    doc.change("a", shape({ x: 3 }));
    expect(doc.receive(0, {})).toBe(false);
    expect(doc.receive(1, { b: shape() })).toBe(true);
    expect([...doc.shapes.keys()]).toEqual(["b"]);
  });

  it("orders by index then id and hides deleted shapes", () => {
    const { doc } = setup();
    doc.receive(0, {
      b: shape({ index: "2" }),
      a: shape({ index: "2" }),
      c: shape({ index: "1" }),
      d: shape({ isDeleted: true }),
    });
    expect(doc.visible().map(([id]) => id)).toEqual(["c", "a", "b"]);
  });
});
