import Dexie, { type EntityTable } from "dexie";

interface StoredBoard {
  /** Hash of the board key, so the key itself is not an index. */
  id: string;
  data: Uint8Array;
  /** This browser's peer identity for this board. A host needs it to resume. */
  secret: Uint8Array;
}

/** What the board list shows. Kept apart from the document, which the worker writes. */
export interface BoardInfo {
  id: string;
  ticket: string;
  name: string;
  /** PNG data URL, empty for an empty board. */
  preview: string;
  updated: number;
}

/** An image's bytes kept in this browser. `uploaded` is false until a server has it. */
export interface StoredFile {
  /** `<board id>/<file id>`. */
  key: string;
  board: string;
  dataURL: string;
  mimeType: string;
  created: number;
  uploaded: boolean;
}

export const db = new Dexie("driftboard") as Dexie & {
  files: EntityTable<StoredFile, "key">;
  boards: EntityTable<StoredBoard, "id">;
  info: EntityTable<BoardInfo, "id">;
  /** Shapes the user added from Excalidraw libraries, shared by all boards. */
  library: EntityTable<{ id: "items"; items: unknown }, "id">;
};

db.version(1).stores({ boards: "id", settings: "name" });
db.version(2).stores({ settings: null });
db.version(3).stores({ info: "id, updated" });
db.version(4).stores({ library: "id" });
db.version(5).stores({ files: "key, board" });

/** Records a board's latest look. Opening one without changing it keeps its date. */
export function remember(id: string, ticket: string, preview: string) {
  return db.transaction("rw", db.info, async () => {
    const old = await db.info.get(id);
    // Boards nobody has drawn on would only clutter the list.
    if (!old && !preview) return;
    const updated = old && old.preview === preview ? old.updated : Date.now();
    await db.info.put({ id, ticket, name: old?.name ?? "", preview, updated });
  });
}

export async function boardId(ticket: string): Promise<string> {
  const key = new TextEncoder().encode(ticket.split("|")[2] ?? "");
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", key));
  return Array.from(hash, (b) => b.toString(16).padStart(2, "0")).join("");
}
