/** One peer cannot flood the editor: at most ~30 updates a second, and 200 peers tracked. */
const lastHeard = new Map<string, number>();
const MIN_GAP_MS = 30;
const MAX_PEERS = 200;
const FORGET_MS = 10_000;

export function admit(peer: string, now = Date.now(), heard = lastHeard): boolean {
  const last = heard.get(peer);
  if (last === undefined && heard.size >= MAX_PEERS) {
    // Peers that went quiet make room, so old ids cannot lock out new ones.
    for (const [id, at] of heard) if (now - at > FORGET_MS) heard.delete(id);
    if (heard.size >= MAX_PEERS) return false;
  }
  if (last !== undefined && now - last < MIN_GAP_MS) return false;
  heard.set(peer, now);
  return true;
}
