/** One drawing element as stored in the shared document. */
export type Fields = Record<string, unknown>;

export type Change = [id: string, fields: Fields];

/** Short-lived state shared with other peers. Never stored. */
export interface Presence {
  x: number;
  y: number;
  name: string;
  down: boolean;
  selected: string[];
}

export interface Link {
  peer: string;
  relayed: boolean;
  rtt: number;
}

export type ToWorker =
  /** `copy` seeds a new board with the saved content of another. */
  | { type: "open"; ticket: string | null; copy?: string }
  | { type: "upsert"; seq: number; changes: Change[] }
  | { type: "presence"; state: Presence }
  /** The tab is closing: save now. */
  | { type: "flush" };

export type FromWorker =
  | { type: "ready"; ticket: string; host: boolean }
  /** `seq` is the last local batch included in this snapshot. */
  | { type: "board"; seq: number; elements: Record<string, Fields> }
  | { type: "peers"; count: number }
  | { type: "network"; id: string; links: Link[] }
  | { type: "presence"; peer: string; state: Presence }
  | { type: "error"; message: string };

/** Tickets are `peer|relay|key`. A browser can only be dialled through a relay. */
export const hasRelay = (ticket: string) => !!ticket.split("|")[1];
