import { describe, expect, it } from "vitest";
import { Bridge, type Element } from "./bridge";

const box = (version: number, more: Record<string, unknown> = {}): Element => ({
  id: "a", type: "rectangle", version, x: 0, y: 0, width: 10, height: 10,
  index: "a0", isDeleted: false, ...more,
});

describe("Bridge", () => {
  it("writes only changed fields, without replica bookkeeping", () => {
    const bridge = new Bridge();
    const first = bridge.local([box(1)])!;
    expect(first.changes[0][1]).not.toHaveProperty("version");
    expect(bridge.local([box(2, { x: 5 })])!.changes).toEqual([["a", { x: 5 }]]);
    expect(bridge.local([box(3, { x: 5 })])).toBeNull();
  });

  it("applies remote fields with a new version and does not echo them", () => {
    const bridge = new Bridge();
    const { seq } = bridge.local([box(1)])!;
    const next = bridge.remote(seq, { a: { ...box(0), y: 9 } }, [box(1)])!;
    expect(next[0]).toMatchObject({ y: 9, version: 2 });
    expect(bridge.local(next)).toBeNull();
  });

  it("ignores a snapshot older than the latest local write", () => {
    const bridge = new Bridge();
    bridge.local([box(1)]);
    bridge.local([box(2, { x: 5 })]);
    expect(bridge.remote(1, { a: box(0) }, [box(2, { x: 5 })])).toBeNull();
  });

  it("still writes an edit that was pending when a remote one arrived", () => {
    const bridge = new Bridge();
    const { seq } = bridge.local([box(1)])!;
    const next = bridge.remote(seq, { a: { ...box(0), y: 9 } }, [box(2, { x: 5 })])!;
    expect(bridge.local(next)!.changes).toEqual([["a", { x: 5 }]]);
  });

  it("is not fooled by reordered object keys", () => {
    const bridge = new Bridge();
    const mine = box(1, { boundElements: [{ type: "arrow", id: "x" }] });
    const { seq } = bridge.local([mine])!;
    const echo = { ...mine, boundElements: [{ id: "x", type: "arrow" }] };
    expect(bridge.remote(seq, { a: echo }, [mine])).toBeNull();
  });

  it("keeps untouched elements identical", () => {
    const bridge = new Bridge();
    const mine = box(1);
    const { seq } = bridge.local([mine])!;
    const other = { ...box(0), id: "b", index: "a1" };
    const next = bridge.remote(seq, { a: mine, b: other }, [mine])!;
    expect(next[0]).toBe(mine);
    expect(next.map((e) => e.id)).toEqual(["a", "b"]);
  });

  it("deletes an invisible shape the editor dropped", () => {
    const bridge = new Bridge();
    bridge.local([box(1, { width: 0, height: 0 })]);
    expect(bridge.local([])!.changes).toEqual([["a", { isDeleted: true }]]);
  });
});
