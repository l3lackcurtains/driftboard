import { useState } from "react";
import { CloseIcon } from "./icons";
import type { Link } from "./messages";

interface Props {
  id: string;
  role: string;
  relay: string;
  links: Link[];
  /** Names of peers heard from, by peer id. */
  names: Map<string, string>;
  onClose: () => void;
  /** Start a new board seeded with this one's content, with a fresh link. */
  onFork: () => void;
}

const short = (id: string) => id.slice(0, 8);
const host = (url: string) => URL.parse(url)?.hostname.replace(/\.$/, "") ?? "none yet";

function Peer({ id, name, route, rtt }: { id: string; name?: string; route: string; rtt?: number }) {
  return (
    <li>
      <div>
        <strong>{name || "Peer"}</strong>
        <code>{short(id)}</code>
      </div>
      <span className="badge">{route}</span>
      <small>{rtt === undefined ? "–" : `${rtt} ms`}</small>
    </li>
  );
}

/** Who this tab is connected to, and by what route. */
export function Network({ id, role, relay, links, names, onClose, onFork }: Props) {
  const connected = new Set(links.map((link) => link.peer));
  const indirect = [...names.keys()].filter((peer) => !connected.has(peer));
  const [confirmFork, setConfirmFork] = useState(false);
  return (
    <aside className="card network" aria-label="Network">
      <header>
        <h2>Network</h2>
        <button type="button" className="ghost icon" aria-label="Close" onClick={onClose}>
          {CloseIcon}
        </button>
      </header>
      <dl>
        <dt>You</dt>
        <dd>
          <code>{short(id)}</code> · {role}
        </dd>
        <dt>Relay</dt>
        <dd>{host(relay)}</dd>
      </dl>
      <ul>
        {links.map((link) => (
          <Peer
            key={link.peer}
            id={link.peer}
            name={names.get(link.peer)}
            route={link.relayed ? "relay" : "direct"}
            rtt={link.rtt}
          />
        ))}
        {indirect.map((peer) => (
          <Peer key={peer} id={peer} name={names.get(peer)} route="via creator" />
        ))}
      </ul>
      {!links.length && !indirect.length && <p>No peers connected yet.</p>}
      <footer>
        {confirmFork ? (
          <>
            <p>
              Creates a new board with this content and a new link, for you to share with only
              who you choose. The old link still works for anyone who already has it — there is
              no way to cut them off from it, only to stop using it yourself.
            </p>
            <button type="button" className="danger" autoFocus onBlur={() => setConfirmFork(false)} onClick={onFork}>
              Start fresh with a new link
            </button>
          </>
        ) : (
          <button type="button" className="ghost" onClick={() => setConfirmFork(true)}>
            Fork this board…
          </button>
        )}
      </footer>
    </aside>
  );
}
