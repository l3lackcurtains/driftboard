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
  /** Hands fetched images to the editor. */
  show(files: BinaryFile[]): void;
  /** Number of images waiting for a server. */
  waiting(count: number): void;
  retryMs?: number;
}

/**
 * Keeps image bytes out of the document. The document holds a small record
 * per image (`file:<id>` with the hash of the encrypted bytes); the bytes live
 * on Blossom servers, encrypted with a key derived from the board key.
 */
export class FileSync {
  private key: Promise<CryptoKey>;
  /** Ids whose upload finished or whose record we have seen. */
  private done = new Set<string>();
  private busy = new Set<string>();
  private unsent = new Set<string>();
  private timers = new Set<ReturnType<typeof setTimeout>>();
  private closed = false;

  constructor(private o: Options) {
    this.key = imageKey(o.boardKey);
  }

  /** Resumes uploads that never finished, e.g. the tab closed while offline. */
  async resume() {
    for (const file of await this.o.store.notUploaded()) {
      if (file.board === this.o.board) void this.send(file.key.slice(file.board.length + 1), file);
    }
  }

  /** Files in the editor. Cheap to call on every change. */
  local(files: Record<string, BinaryFile>) {
    for (const file of Object.values(files)) {
      if (this.done.has(file.id) || this.busy.has(file.id) || !IMAGE_TYPES.test(file.mimeType)) continue;
      const stored: StoredFile = { ...file, key: `${this.o.board}/${file.id}`, board: this.o.board, uploaded: false };
      void this.o.store.put(stored).then(() => this.send(file.id, stored));
    }
  }

  /** Records from the document. Fetches the ones this browser lacks. */
  remote(records: Record<string, Fields>) {
    for (const [name, record] of Object.entries(records)) {
      if (!name.startsWith(PREFIX)) continue;
      const id = name.slice(PREFIX.length);
      const { hash, mime, size } = record;
      if (this.done.has(id) || this.busy.has(id)) continue;
      if (typeof hash !== "string" || !HASH.test(hash)) continue;
      if (typeof mime !== "string" || !IMAGE_TYPES.test(mime)) continue;
      if (typeof size !== "number" || size > MAX_BLOB) continue;
      void this.fetch(id, hash, mime);
    }
  }

  close() {
    this.closed = true;
    for (const timer of this.timers) clearTimeout(timer);
  }

  private later(task: () => void) {
    const timer = setTimeout(() => {
      this.timers.delete(timer);
      if (!this.closed) task();
    }, this.o.retryMs ?? 15_000);
    this.timers.add(timer);
  }

  private async send(id: string, file: StoredFile) {
    if (this.busy.has(id) || this.done.has(id)) return;
    this.busy.add(id);
    this.unsent.add(id);
    this.o.waiting(this.unsent.size);
    try {
      const { bytes } = fromDataURL(file.dataURL);
      const blob = await seal(await this.key, bytes);
      const { hash, stored } = await upload(this.o.servers, blob);
      if (!stored) throw new Error("no server accepted the image");
      this.o.publish(PREFIX + id, { type: "file", hash, mime: file.mimeType, size: blob.length });
      await this.o.store.put({ ...file, uploaded: true });
      this.done.add(id);
      this.unsent.delete(id);
      this.o.waiting(this.unsent.size);
    } catch {
      this.later(() => void this.send(id, file));
    } finally {
      this.busy.delete(id);
    }
  }

  private async fetch(id: string, hash: string, mime: string) {
    this.busy.add(id);
    try {
      const have = await this.o.store.get(`${this.o.board}/${id}`);
      let dataURL = have?.dataURL;
      if (!dataURL) {
        const bytes = await open(await this.key, await download(this.o.servers, hash));
        dataURL = toDataURL(bytes, mime);
        await this.o.store.put({ key: `${this.o.board}/${id}`, board: this.o.board, dataURL, mimeType: mime, created: Date.now(), uploaded: true });
      }
      this.o.show([{ id, dataURL, mimeType: mime, created: have?.created ?? Date.now() }]);
      this.done.add(id);
    } catch {
      this.later(() => void this.fetch(id, hash, mime));
    } finally {
      this.busy.delete(id);
    }
  }
}
