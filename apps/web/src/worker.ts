import { boardId, db, identity } from "./db";
import type { FromWorker, ToWorker } from "./messages";
import init, { Peer } from "./pkg/driftboard_wasm.js";

const send = (message: FromWorker) => postMessage(message);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const fail = (e: unknown) =>
  send({ type: "error", message: e instanceof Error ? e.message : String(e) });

let peer: Peer;
let ready: Promise<void>;
/** Last local batch written to the document. */
let seq = 0;

/**
 * Only one tab per browser may use the stored identity and write storage.
 * Other tabs get a throwaway identity and sync like any other peer.
 */
function claimPrimary(): Promise<boolean> {
  return new Promise((resolve) => {
    void navigator.locks.request("driftboard-primary", { ifAvailable: true }, (lock) => {
      resolve(lock !== null);
      // Hold the lock for the life of the worker.
      return lock ? new Promise<never>(() => {}) : undefined;
    });
  });
}

async function open(ticket: string | null) {
  await init();
  const primary = await claimPrimary();
  const secret = primary ? await identity() : crypto.getRandomValues(new Uint8Array(32));
  const stored = ticket ? await db.boards.get(await boardId(ticket)) : undefined;

  peer = await Peer.open(ticket, secret, stored?.data);
  const link = peer.ticket();
  const id = await boardId(link);
  send({ type: "ready", ticket: link, host: peer.is_host() });

  const publish = () => send({ type: "board", seq, shapes: JSON.parse(peer.elements()) });
  const save = async () => {
    if (primary) await db.boards.put({ id, data: peer.save() });
  };

  const changes = peer.changes();
  void (async () => {
    while (await changes.next()) {
      publish();
      await save().catch(fail);
    }
  })();

  const peers = peer.peers();
  void (async () => {
    for (let n = await peers.next(); n !== undefined; n = await peers.next()) {
      send({ type: "peers", count: n });
    }
  })();

  const presence = peer.presence()!;
  void (async () => {
    for (let m = await presence.next(); m !== undefined; m = await presence.next()) {
      try {
        const [from, data] = JSON.parse(m) as [string, string];
        const { x, y } = JSON.parse(data);
        if (Number.isFinite(x) && Number.isFinite(y)) send({ type: "cursor", peer: from, x, y });
      } catch {
        // Ignore a peer's malformed message.
      }
    }
  })();

  publish();
  await save();
  if (!peer.is_host()) void keepSynced();
}

async function keepSynced() {
  let delay = 1000;
  for (;;) {
    const started = Date.now();
    await peer.sync().catch(fail);
    if (Date.now() - started > 60_000) delay = 1000;
    await sleep(delay);
    delay = Math.min(delay * 2, 8000);
  }
}

onmessage = async ({ data }: MessageEvent<ToWorker>) => {
  try {
    if (data.type === "open") ready = open(data.ticket);
    await ready;
    if (data.type === "cursor") {
      // Presence is best effort.
      await peer.send_presence(JSON.stringify({ x: data.x, y: data.y })).catch(() => {});
    }
    if (data.type === "upsert") {
      seq = data.seq;
      for (const [id, fields] of data.changes) peer.upsert(id, JSON.stringify(fields));
    }
  } catch (e) {
    fail(e);
  }
};
