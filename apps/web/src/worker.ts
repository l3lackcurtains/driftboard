import { boardId, db } from "./db";
import { hasRelay } from "./messages";
import type { FromWorker, Presence, ToWorker } from "./messages";
import init, { Peer } from "./pkg/driftboard_wasm.js";

const send = (message: FromWorker) => postMessage(message);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const fail = (e: unknown) =>
  send({ type: "error", message: e instanceof Error ? e.message : String(e) });

let peer: Peer;
/** Saves immediately. Set once the board is open. */
let saveNow = async () => {};
let ready: Promise<void>;
/** Last local batch written to the document. */
let seq = 0;

/**
 * Only one tab per board may use its stored identity and write its storage.
 * Other tabs on the same board get a throwaway identity and sync like any peer.
 */
function claim(id: string): Promise<boolean> {
  return new Promise((resolve) => {
    void navigator.locks.request(`driftboard:${id}`, { ifAvailable: true }, (lock) => {
      resolve(lock !== null);
      // Hold the lock for the life of the worker.
      return lock ? new Promise<never>(() => {}) : undefined;
    });
  });
}

/** Runs `task` at most once per `ms`, covering every call made in between. */
function throttle(ms: number, task: () => void) {
  let waiting = false;
  return () => {
    if (waiting) return;
    waiting = true;
    setTimeout(() => {
      waiting = false;
      task();
    }, ms);
  };
}

/** One peer cannot flood the editor: at most ~30 updates a second, and 200 peers tracked. */
const lastHeard = new Map<string, number>();
const MIN_GAP_MS = 30;
const MAX_PEERS = 200;

function admit(peer: string, now = Date.now()): boolean {
  const last = lastHeard.get(peer);
  if (last === undefined && lastHeard.size >= MAX_PEERS) return false;
  if (last !== undefined && now - last < MIN_GAP_MS) return false;
  lastHeard.set(peer, now);
  return true;
}

/** Validates another peer's message. */
function parsePresence(json: string): Presence | null {
  const { x, y, name, down, selected } = JSON.parse(json);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  return {
    x,
    y,
    name: String(name ?? "").slice(0, 40),
    down: down === true,
    selected: Array.isArray(selected) ? selected.filter((id) => typeof id === "string") : [],
  };
}

async function open(ticket: string | null, copy?: string) {
  await init();
  const known = ticket ? await boardId(ticket) : null;
  let primary = known ? await claim(known) : true;
  const stored = known ? await db.boards.get(known) : undefined;
  const secret = (primary && stored?.secret) || crypto.getRandomValues(new Uint8Array(32));

  const seed = !known && copy ? (await db.boards.get(copy))?.data : stored?.data;

  peer = await Peer.open(ticket, secret, seed, import.meta.env.VITE_RELAY || undefined);
  const link = peer.ticket();
  const id = await boardId(link);
  if (!known) primary = await claim(id);
  send({ type: "ready", ticket: link, host: peer.is_host() });
  // On a slow network the relay connects later; then the link becomes usable.
  if (peer.is_host() && !hasRelay(link)) {
    void peer.online().then(() => send({ type: "ready", ticket: peer.ticket(), host: true }));
  }

  const publish = () => send({ type: "board", seq, elements: JSON.parse(peer.elements()) });
  const save = async () => {
    if (primary) await db.boards.put({ id, data: peer.save(), secret });
  };

  saveNow = save;

  // A stroke produces many changes; redrawing and saving each one is too slow.
  const publishSoon = throttle(50, publish);
  const saveSoon = throttle(200, () => void save().catch(fail));
  const changes = peer.changes();
  void (async () => {
    while (await changes.next()) {
      publishSoon();
      saveSoon();
    }
  })();

  const report = () => send({ type: "network", id: peer.id(), links: JSON.parse(peer.links()) });
  report();
  setInterval(report, 2000);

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
        if (!admit(from)) continue;
        const state = parsePresence(data);
        if (state) send({ type: "presence", peer: from, state });
      } catch {
        // Ignore a peer's malformed message.
      }
    }
  })();

  publish();
  await save();
  if (!peer.is_host()) {
    // Dialling before a relay is connected only wastes a retry cycle.
    await Promise.race([peer.online(), sleep(10_000)]).catch(() => {});
    void keepSynced();
  }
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
    if (data.type === "open") ready = open(data.ticket, data.copy);
    await ready;
    if (data.type === "presence") {
      // Presence is best effort.
      await peer.send_presence(JSON.stringify(data.state)).catch(() => {});
    }
    if (data.type === "flush") await saveNow();
    if (data.type === "upsert") {
      seq = data.seq;
      for (const [id, fields] of data.changes) peer.upsert(id, JSON.stringify(fields));
    }
  } catch (e) {
    fail(e);
  }
};
