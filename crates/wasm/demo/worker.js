import init, { Peer } from "./pkg/driftboard_wasm.js";

const status = (text) => postMessage({ type: "status", text });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let peer;
let ready;

async function open(ticket) {
  await init();
  peer = await Peer.open(ticket, undefined);
  const publish = () => postMessage({ type: "board", elements: peer.elements() });
  const changes = peer.changes();
  publish();
  (async () => {
    while (await changes.next()) publish();
  })();
  (async () => {
    let delay = 1000;
    for (;;) {
      const started = Date.now();
      status("sync session started");
      try {
        await peer.sync();
      } catch (e) {
        status("disconnected: " + e.message);
      }
      if (Date.now() - started > 60000) delay = 1000;
      await sleep(delay);
      delay = Math.min(delay * 2, 8000);
    }
  })();
}

onmessage = async ({ data }) => {
  try {
    if (data.type === "open") ready = open(data.ticket);
    await ready;
    if (data.type === "upsert") peer.upsert(data.id, JSON.stringify(data.element));
  } catch (e) {
    status("error: " + e.message);
  }
};
