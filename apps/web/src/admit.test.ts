import { describe, expect, it } from "vitest";
import { admit } from "./admit";

describe("admit", () => {
  it("drops a peer that talks faster than every 30 ms", () => {
    const heard = new Map<string, number>();
    expect(admit("a", 1000, heard)).toBe(true);
    expect(admit("a", 1010, heard)).toBe(false);
    expect(admit("a", 1031, heard)).toBe(true);
  });

  it("stops tracking new peers at 200, but forgets quiet ones to make room", () => {
    const heard = new Map<string, number>();
    for (let i = 0; i < 200; i++) expect(admit(`p${i}`, 1000, heard)).toBe(true);
    expect(admit("new", 2000, heard)).toBe(false);
    expect(admit("new", 12_000, heard)).toBe(true);
    expect(heard.size).toBe(1);
  });
});
