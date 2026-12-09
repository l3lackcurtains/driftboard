import { schnorr } from "@noble/curves/secp256k1.js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { hex, unhex, authorization, download, fromDataURL, imageKey, open, seal, sha256, toDataURL, upload } from "./blob";

const bytes = (...n: number[]) => new Uint8Array(n);
const keyA = "aa".repeat(32);
const keyB = "bb".repeat(32);

afterEach(() => vi.unstubAllGlobals());

describe("encryption", () => {
  it("round trips and rejects another board's key", async () => {
    const data = bytes(1, 2, 3, 250);
    const sealed = await seal(await imageKey(keyA), data);
    expect(sealed.length).toBe(12 + data.length + 16);
    expect(await open(await imageKey(keyA), sealed)).toEqual(data);
    await expect(open(await imageKey(keyB), sealed)).rejects.toThrow();
    sealed[sealed.length - 1] ^= 1;
    await expect(open(await imageKey(keyA), sealed)).rejects.toThrow();
  });

  it("data URLs round trip", () => {
    const data = new Uint8Array(70_000).map((_, i) => i % 251);
    const back = fromDataURL(toDataURL(data, "image/png"));
    expect(back.mime).toBe("image/png");
    expect(back.bytes).toEqual(data);
    expect(() => fromDataURL("https://example.com/x.png")).toThrow();
  });
});

describe("upload authorisation", () => {
  it("is a valid signed upload event for the hash", async () => {
    const hash = await sha256(bytes(9));
    const header = await authorization(hash, 1_000);
    const event = JSON.parse(atob(header.replace("Nostr ", "")));
    expect(event.kind).toBe(24242);
    expect(event.tags).toContainEqual(["x", hash]);
    expect(event.tags).toContainEqual(["t", "upload"]);
    const id = await sha256(
      new TextEncoder().encode(JSON.stringify([0, event.pubkey, event.created_at, event.kind, event.tags, event.content])) as Uint8Array<ArrayBuffer>,
    );
    expect(event.id).toBe(id);
    expect(schnorr.verify(unhex(event.sig), unhex(id), unhex(event.pubkey))).toBe(true);
    expect(hex(unhex(id))).toBe(id);
  });
});

describe("servers", () => {
  it("uploads to every server and counts the ones that accept", async () => {
    const fetchMock = vi.fn(async (url: string) => new Response(null, { status: url.includes("bad") ? 500 : 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const blob = bytes(1, 2, 3);
    const result = await upload(["https://good/", "https://bad"], blob);
    expect(result).toEqual({ hash: await sha256(blob), stored: 1 });
    expect(fetchMock.mock.calls[0][0]).toBe("https://good/upload");
  });

  it("falls back to the next server and refuses content that does not match the hash", async () => {
    const real = bytes(5, 5, 5);
    const hash = await sha256(real);
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.startsWith("https://down")) throw new Error("offline");
        if (url.startsWith("https://liar")) return new Response(bytes(6, 6, 6));
        return new Response(real);
      }),
    );
    expect(await download(["https://down", "https://liar", "https://ok"], hash)).toEqual(real);
    await expect(download(["https://liar"], hash)).rejects.toThrow("not found");
  });

  it("rejects oversized images before sending", async () => {
    vi.stubGlobal("fetch", vi.fn());
    await expect(upload(["https://x"], new Uint8Array(9 * 1024 * 1024))).rejects.toThrow("too large");
  });
});
