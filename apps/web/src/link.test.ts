import { describe, expect, it } from "vitest";
import { parseLink } from "./link";

const key = "ab".repeat(32);
const ticket = `peerid|https://relay.example/|${key}`;

describe("parseLink", () => {
  it("accepts a full link, a fragment and a bare ticket", () => {
    expect(parseLink(`https://board.example/#${encodeURIComponent(ticket)}`)).toBe(ticket);
    expect(parseLink(`#${encodeURIComponent(ticket)}`)).toBe(ticket);
    expect(parseLink(`  ${ticket}\n`)).toBe(ticket);
  });

  it("accepts a ticket without a relay (not shareable yet, but valid)", () => {
    expect(parseLink(`peerid||${key}`)).toBe(`peerid||${key}`);
  });

  it("rejects anything else", () => {
    for (const bad of ["", "hello", "https://example.com/", `peerid|relay|short`, "#%E0%A4%A", `a|b|${key}|1|2|3`]) {
      expect(parseLink(bad)).toBeNull();
    }
  });
});
