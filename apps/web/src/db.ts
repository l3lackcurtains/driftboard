import Dexie, { type EntityTable } from "dexie";

interface StoredBoard {
  /** Hash of the board key, so the key itself is not an index. */
  id: string;
  data: Uint8Array;
}

interface Setting {
  name: "secret";
  value: Uint8Array;
}

export const db = new Dexie("driftboard") as Dexie & {
  boards: EntityTable<StoredBoard, "id">;
  settings: EntityTable<Setting, "name">;
};

db.version(1).stores({ boards: "id", settings: "name" });

/** This browser's long-term peer identity. */
export function identity(): Promise<Uint8Array> {
  return db.transaction("rw", db.settings, async () => {
    const stored = await db.settings.get("secret");
    if (stored) return stored.value;
    const value = crypto.getRandomValues(new Uint8Array(32));
    await db.settings.add({ name: "secret", value });
    return value;
  });
}

export async function boardId(ticket: string): Promise<string> {
  const key = new TextEncoder().encode(ticket.split("|")[2] ?? "");
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", key));
  return Array.from(hash, (b) => b.toString(16).padStart(2, "0")).join("");
}
