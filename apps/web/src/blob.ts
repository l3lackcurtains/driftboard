import { schnorr } from "@noble/curves/secp256k1.js";

/** Largest image, after encryption. */
export const MAX_BLOB = 8 * 1024 * 1024;
/** Kinds the editor can show. Anything else in a document is ignored. */
export const IMAGE_TYPES = /^image\/(png|jpeg|gif|webp|svg\+xml|avif|bmp)$/;

const enc = new TextEncoder();
const hex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
const unhex = (text: string) => Uint8Array.from(text.match(/../g) ?? [], (h) => Number.parseInt(h, 16));
const digest = async (data: Uint8Array<ArrayBuffer>) =>
  new Uint8Array(await crypto.subtle.digest("SHA-256", data));

export const sha256 = async (data: Uint8Array<ArrayBuffer>) => hex(await digest(data));

/** Image bytes are encrypted with a key derived from the board key, so a server stores noise. */
export async function imageKey(boardKeyHex: string): Promise<CryptoKey> {
  const ikm = await crypto.subtle.importKey("raw", unhex(boardKeyHex), "HKDF", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "HKDF", hash: "SHA-256", salt: new Uint8Array(), info: enc.encode("driftboard image v1") },
    ikm,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

/** `iv || ciphertext`. */
export async function seal(key: CryptoKey, data: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, data));
  const out = new Uint8Array(iv.length + sealed.length);
  out.set(iv);
  out.set(sealed, iv.length);
  return out;
}

/** Throws if the bytes were not sealed with this key. */
export async function open(key: CryptoKey, blob: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
  if (blob.length < 13) throw new Error("blob too short");
  const iv = blob.slice(0, 12);
  return new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, blob.slice(12)));
}

export function toDataURL(bytes: Uint8Array, mime: string): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return `data:${mime};base64,${btoa(binary)}`;
}

export function fromDataURL(url: string): { mime: string; bytes: Uint8Array<ArrayBuffer> } {
  const match = /^data:([^;,]+);base64,(.*)$/s.exec(url);
  if (!match) throw new Error("not a base64 data URL");
  const raw = atob(match[2]);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return { mime: match[1], bytes };
}

/** A throwaway identity: Blossom servers want a signed event, not an account. */
const secret = schnorr.utils.randomSecretKey();

/** BUD-02 upload authorisation: a signed Nostr event of kind 24242. */
export async function authorization(hash: string, now = Math.floor(Date.now() / 1000)) {
  const pubkey = hex(schnorr.getPublicKey(secret));
  const tags = [["t", "upload"], ["x", hash], ["expiration", String(now + 300)]];
  const content = "Upload driftboard image";
  const id = hex(await digest(enc.encode(JSON.stringify([0, pubkey, now, 24242, tags, content]))));
  const sig = hex(schnorr.sign(unhex(id), secret));
  const event = { id, pubkey, created_at: now, kind: 24242, tags, content, sig };
  return `Nostr ${btoa(JSON.stringify(event))}`;
}

const TIMEOUT = 20_000;
const base = (server: string) => server.replace(/\/+$/, "");

/** Stores `blob` on every server. Resolves with how many accepted it. */
export async function upload(servers: string[], blob: Uint8Array<ArrayBuffer>): Promise<{ hash: string; stored: number }> {
  if (blob.length > MAX_BLOB) throw new Error("image too large");
  const hash = await sha256(blob);
  const auth = await authorization(hash);
  const results = await Promise.allSettled(
    servers.map(async (server) => {
      const response = await fetch(`${base(server)}/upload`, {
        method: "PUT",
        headers: { Authorization: auth, "Content-Type": "application/octet-stream", "X-SHA-256": hash },
        body: blob,
        signal: AbortSignal.timeout(TIMEOUT),
      });
      if (!response.ok) throw new Error(`${server}: ${response.status}`);
    }),
  );
  return { hash, stored: results.filter((r) => r.status === "fulfilled").length };
}

/** The body, or null as soon as it passes `max` bytes, so a bad server cannot fill memory. */
async function readCapped(response: Response, max: number): Promise<Uint8Array<ArrayBuffer> | null> {
  if (Number(response.headers.get("content-length") ?? 0) > max) return null;
  if (!response.body) {
    const all = new Uint8Array(await response.arrayBuffer());
    return all.length <= max ? all : null;
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > max) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let at = 0;
  for (const chunk of chunks) {
    out.set(chunk, at);
    at += chunk.length;
  }
  return out;
}

/** First server that has it, checked against the hash so a server cannot swap the content. */
export async function download(servers: string[], hash: string): Promise<Uint8Array<ArrayBuffer>> {
  for (const server of servers) {
    try {
      const response = await fetch(`${base(server)}/${hash}`, { signal: AbortSignal.timeout(TIMEOUT) });
      if (!response.ok) continue;
      const bytes = await readCapped(response, MAX_BLOB);
      if (bytes && (await sha256(bytes)) === hash) return bytes;
    } catch {
      // Try the next server.
    }
  }
  throw new Error("not found on any server");
}

export { hex, unhex };
