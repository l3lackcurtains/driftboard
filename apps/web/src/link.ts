/** Where shared links point. Desktop builds set `VITE_SHARE_URL` to a public address. */
const base = () => String(import.meta.env.VITE_SHARE_URL || location.origin).replace(/\/+$/, "");

export const shareLink = (ticket: string) => `${base()}/#${encodeURIComponent(ticket)}`;

/**
 * The ticket in whatever the user pasted: a full link, `#...`, or the bare ticket.
 * Returns null unless it has the shape `peer|relay|key`.
 */
export function parseLink(text: string): string | null {
  const trimmed = text.trim();
  const at = trimmed.indexOf("#");
  const raw = at >= 0 ? trimmed.slice(at + 1) : trimmed;
  let ticket: string;
  try {
    ticket = decodeURIComponent(raw);
  } catch {
    return null;
  }
  const [peer, relay, key, ...rest] = ticket.split("|");
  if (!peer || relay === undefined || !/^[0-9a-f]{64}$/.test(key ?? "") || rest.length > 1) return null;
  return ticket;
}
