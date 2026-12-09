import { download, fromDataURL, IMAGE_TYPES, imageKey, MAX_BLOB, open, seal, toDataURL, upload } from "./blob";
import type { StoredFile } from "./db";
import type { Fields } from "./messages";

/** What Excalidraw calls a file. */
export interface BinaryFile {
  id: string;
  dataURL: string;
  mimeType: string;
  created: number;
}

export const PREFIX = "file:";
const HASH = /^[0-9a-f]{64}$/;
/** Downloads in flight at once, and `file:` records looked at per snapshot. */
const MAX_ACTIVE = 4;
const MAX_RECORDS = 500;

export interface Store {
  get(id: string): Promise<StoredFile | undefined>;
  put(file: StoredFile): Promise<unknown>;
  /** Files added here that no server has yet. */
  notUploaded(): Promise<StoredFile[]>;
}

interface Options {
  board: string;
  boardKey: string;
  servers: string[];
  store: Store;
  /** Writes a `file:<id>` record to the document. */
  publish(id: string, fields: Fields): void;
  /** Hands images to the editor. */
  show(files: BinaryFile[]): void;
  /** Number of images waiting for a server. */
  waiting(count: number): void;
  /** First retry delay; doubles per failure up to 20 times this. */
  retryMs?: number;
}

/**
 * Keeps image bytes out of the document. The document holds a small record
 * per image (`file:<id>` with the hash of the encrypted bytes); the bytes live
 * on Blossom servers, encrypted with a key derived from the board key.
 */
export class FileSync {
  private key: Promise<CryptoKey>;
  /** Ids whose upload finished or whose image is in the editor. */
  private done = new Set<string>();
  /** Ids being worked on right now. */
  private busy = new Set<string>();
  /** Ids with a retry scheduled: nothing else may start them meanwhile. */
  private waiting = new Set<string>();
  private attempts = new Map<string, number>();
  private unsent = new Set<string>();
  private queue: Array<() => Promise<void>> = [];
  private active = 0;
  private timers = new Set<ReturnType<typeof setTimeout>>();
  private closed = false;

  constructor(private o: Options) {
    this.key = imageKey(o.boardKey);
  }

  /** Brings back images added here earlier and finishes uploads that never completed. */
  async resume() {
    const files = (await this.o.store.notUploaded()).filter((f) => f.board === this.o.board);
    if (!files.length) return;
    this.o.show(files.map(({ key, dataURL, mimeType, created }) => ({ id: key.slice(this.o.board.length + 1), dataURL, mimeType, created })));
    for (const file of files) void this.send(file.key.slice(file.board.length + 1), file);
  }

  /** Files in the editor. Cheap to call on every change. */
  local(files: Record<string, BinaryFile>) {
    for (const file of Object.values(files)) {
      if (!this.free(file.id) || !IMAGE_TYPES.test(file.mimeType)) continue;
      const stored: StoredFile = { ...file, key: `${this.o.board}/${file.id}`, board: this.o.board, uploaded: false };
      this.busy.add(file.id);
      // The upload goes ahead even if this browser cannot keep a copy.
      void this.o.store
        .put(stored)
        .catch(() => {})
        .then(() => {
          this.busy.delete(file.id);
          return this.send(file.id, stored);
        });
    }
  }

  /** Records from the document. Fetches the ones this browser lacks. */
  remote(records: Record<string, Fields>) {
    let seen = 0;
    for (const [name, record] of Object.entries(records)) {
      if (!name.startsWith(PREFIX) || ++seen > MAX_RECORDS) continue;
      const id = name.slice(PREFIX.length);
      const { hash, mime, size } = record;
      if (!this.free(id)) continue;
      if (typeof hash !== "string" || !HASH.test(hash)) continue;
      if (typeof mime !== "string" || !IMAGE_TYPES.test(mime)) continue;
      if (typeof size !== "number" || size > MAX_BLOB) continue;
      this.busy.add(id);
      this.queue.push(() => this.fetch(id, hash, mime));
    }
    this.pump();
  }

  close() {
    this.closed = true;
    this.queue = [];
    for (const timer of this.timers) clearTimeout(timer);
  }

  private free(id: string) {
    return !this.done.has(id) && !this.busy.has(id) && !this.waiting.has(id);
  }

  private pump() {
    while (!this.closed && this.active < MAX_ACTIVE && this.queue.length) {
      const task = this.queue.shift()!;
      this.active++;
      void task().finally(() => {
        this.active--;
        this.pump();
      });
    }
  }

  /** Runs `task` again later, waiting longer after each failure. */
  private retry(id: string, task: () => void) {
    const base = this.o.retryMs ?? 15_000;
    const failures = (this.attempts.get(id) ?? 0) + 1;
    this.attempts.set(id, failures);
    this.waiting.add(id);
    const timer = setTimeout(() => {
      this.timers.delete(timer);
      this.waiting.delete(id);
      if (!this.closed) task();
    }, Math.min(base * 2 ** (failures - 1), base * 20));
    this.timers.add(timer);
  }

  private async send(id: string, file: StoredFile) {
    if (this.closed || this.busy.has(id) || this.done.has(id) || this.waiting.has(id)) return;
    this.busy.add(id);
    this.unsent.add(id);
    this.o.waiting(this.unsent.size);
    try {
      const { bytes } = fromDataURL(file.dataURL);
      const blob = await seal(await this.key, bytes);
      if (this.closed) return;
      const { hash, stored } = await upload(this.o.servers, blob);
      if (!stored) throw new Error("no server accepted the image");
      this.o.publish(PREFIX + id, { type: "file", hash, mime: file.mimeType, size: blob.length });
      // Published: from here on nothing may upload this image again.
      this.done.add(id);
      this.attempts.delete(id);
      this.unsent.delete(id);
      this.o.waiting(this.unsent.size);
      await this.o.store.put({ ...file, uploaded: true }).catch(() => {});
    } catch {
      if (!this.done.has(id)) this.retry(id, () => void this.send(id, file));
    } finally {
      this.busy.delete(id);
    }
  }

  private async fetch(id: string, hash: string, mime: string) {
    if (this.closed) return;
    try {
      const have = await this.o.store.get(`${this.o.board}/${id}`);
      let dataURL = have?.dataURL;
      if (!dataURL) {
        const bytes = await open(await this.key, await download(this.o.servers, hash));
        dataURL = toDataURL(bytes, mime);
        await this.o.store
          .put({ key: `${this.o.board}/${id}`, board: this.o.board, dataURL, mimeType: mime, created: Date.now(), uploaded: true })
          .catch(() => {});
      }
      this.o.show([{ id, dataURL, mimeType: mime, created: have?.created ?? Date.now() }]);
      this.done.add(id);
      this.attempts.delete(id);
    } catch {
      this.retry(id, () => {
        this.busy.add(id);
        this.queue.push(() => this.fetch(id, hash, mime));
        this.pump();
      });
    } finally {
      this.busy.delete(id);
    }
  }
}
