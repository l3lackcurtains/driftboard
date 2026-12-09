import { afterEach, describe, expect, it, vi } from "vitest";
import { toDataURL } from "./blob";
import type { StoredFile } from "./db";
import { type BinaryFile, FileSync, type Store } from "./files";

const key = "cd".repeat(32);

/** A Blossom server that keeps whatever it is given. */
function server() {
  const blobs = new Map<string, Uint8Array<ArrayBuffer>>();
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      const hash = url.split("/").pop()!;
      if (init?.method === "PUT") {
        blobs.set((init.headers as Record<string, string>)["X-SHA-256"]!, init.body as Uint8Array<ArrayBuffer>);
        return new Response(null, { status: 200 });
      }
      const blob = blobs.get(hash);
      return blob ? new Response(blob) : new Response(null, { status: 404 });
    }),
  );
  return blobs;
}

function memory(): Store & { rows: Map<string, StoredFile> } {
  const rows = new Map<string, StoredFile>();
  return {
    rows,
    get: async (k) => rows.get(k),
    put: async (f) => void rows.set(f.key, f),
    notUploaded: async () => [...rows.values()].filter((f) => !f.uploaded),
  };
}

const image: BinaryFile = { id: "img1", dataURL: toDataURL(new Uint8Array([137, 80, 78, 71]), "image/png"), mimeType: "image/png", created: 1 };
const until = async (check: () => boolean) => {
  for (let i = 0; i < 200 && !check(); i++) await new Promise((r) => setTimeout(r, 5));
  expect(check()).toBe(true);
};

afterEach(() => vi.unstubAllGlobals());

function peer(store: Store, extra: Partial<ConstructorParameters<typeof FileSync>[0]> = {}) {
  const records: Record<string, Record<string, unknown>> = {};
  const shown: BinaryFile[] = [];
  const sync = new FileSync({
    board: "b1",
    boardKey: key,
    servers: ["https://blossom"],
    store,
    publish: (id, fields) => void (records[id] = fields),
    show: (files) => shown.push(...files),
    waiting: () => {},
    retryMs: 10,
    ...extra,
  });
  return { sync, records, shown };
}

describe("FileSync", () => {
  it("uploads an image once, then another peer fetches and decrypts it", async () => {
    const blobs = server();
    const a = peer(memory());
    a.sync.local({ img1: image });
    a.sync.local({ img1: image });
    await until(() => "file:img1" in a.records);
    expect(blobs.size).toBe(1);
    expect(a.records["file:img1"]).toMatchObject({ type: "file", mime: "image/png" });
    const stored = [...blobs.values()][0];
    expect(Array.from(stored).join()).not.toContain("137,80,78,71"); // encrypted

    const b = peer(memory());
    b.sync.remote(a.records as never);
    await until(() => b.shown.length === 1);
    expect(b.shown[0]).toMatchObject({ id: "img1", dataURL: image.dataURL, mimeType: "image/png" });
  });

  it("keeps an image for later while offline and uploads when a server answers", async () => {
    let up = false;
    const blobs = server();
    const real = globalThis.fetch;
    vi.stubGlobal("fetch", async (u: string, i?: RequestInit) => (up ? real(u, i) : Promise.reject(new Error("offline"))));
    const store = memory();
    const a = peer(store);
    a.sync.local({ img1: image });
    await until(() => store.rows.get("b1/img1")?.uploaded === false);
    expect(blobs.size).toBe(0);
    up = true;
    await until(() => "file:img1" in a.records);
    expect(store.rows.get("b1/img1")?.uploaded).toBe(true);
    a.sync.close();
  });

  it("resumes an upload that a closed tab left behind", async () => {
    server();
    const store = memory();
    store.rows.set("b1/img1", { ...image, key: "b1/img1", board: "b1", uploaded: false });
    store.rows.set("other/img9", { ...image, id: "img9", key: "other/img9", board: "other", uploaded: false } as StoredFile);
    const a = peer(store);
    await a.sync.resume();
    await until(() => "file:img1" in a.records);
    expect(Object.keys(a.records)).toEqual(["file:img1"]);
  });

  it("ignores malformed or unsafe records", async () => {
    server();
    const b = peer(memory());
    b.sync.remote({
      "file:a": { type: "file", hash: "nothex", mime: "image/png", size: 1 },
      "file:b": { type: "file", hash: "a".repeat(64), mime: "text/html", size: 1 },
      "file:c": { type: "file", hash: "a".repeat(64), mime: "image/png", size: 1e9 },
      "file:d": { type: "file", hash: 5, mime: "image/png", size: 1 },
    });
    await new Promise((r) => setTimeout(r, 30));
    expect(fetch).not.toHaveBeenCalled();
    expect(b.shown).toEqual([]);
  });

  it("does not retry faster than its backoff however often the editor reports the file", async () => {
    const fetchMock = vi.fn(async () => Promise.reject(new Error("down")));
    vi.stubGlobal("fetch", fetchMock);
    const a = peer(memory(), { retryMs: 5000 });
    for (let i = 0; i < 50; i++) {
      a.sync.local({ img1: image });
      await new Promise((r) => setTimeout(r, 2));
    }
    expect(fetchMock.mock.calls.length).toBe(1);
    a.sync.close();
  });

  it("shows images added here but not yet uploaded after a reload", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new Error("offline"))));
    const store = memory();
    store.rows.set("b1/img1", { ...image, key: "b1/img1", board: "b1", uploaded: false });
    const a = peer(store, { retryMs: 1000 });
    await a.sync.resume();
    expect(a.shown.map((f) => f.id)).toEqual(["img1"]);
    a.sync.close();
  });

  it("fetches at most four images at a time", async () => {
    let live = 0;
    let most = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        live++;
        most = Math.max(most, live);
        await new Promise((r) => setTimeout(r, 10));
        live--;
        return new Response(null, { status: 404 });
      }),
    );
    const a = peer(memory(), { retryMs: 10_000 });
    const records: Record<string, Record<string, unknown>> = {};
    for (let i = 0; i < 12; i++) records[`file:i${i}`] = { type: "file", hash: "b".repeat(64), mime: "image/png", size: 5 };
    a.sync.remote(records as never);
    await new Promise((r) => setTimeout(r, 120));
    expect(most).toBeLessThanOrEqual(4);
    a.sync.close();
  });
});
