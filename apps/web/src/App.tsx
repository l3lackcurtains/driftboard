import { Excalidraw, CaptureUpdateAction, exportToCanvas, restoreElements, useHandleLibrary } from "@excalidraw/excalidraw";
import type { ComponentProps } from "react";
import { useEffect, useRef, useState } from "react";
import { Boards, newBoard } from "./Boards";
import { Bridge, type Element } from "./bridge";
import { boardId, db, remember } from "./db";
import { BoardsIcon, CheckIcon, LinkIcon, PlusIcon } from "./icons";
import { FileSync, type BinaryFile } from "./files";
import { shareLink } from "./link";
import { Network } from "./Network";
import { type FromWorker, hasRelay, type Link, type Presence, type ToWorker } from "./messages";

type Props = ComponentProps<typeof Excalidraw>;
type Api = Parameters<NonNullable<Props["excalidrawAPI"]>>[0];
type Collaborators = NonNullable<Parameters<Api["updateScene"]>[0]["collaborators"]>;

// Fonts are served from this origin.
(window as { EXCALIDRAW_ASSET_PATH?: string }).EXCALIDRAW_ASSET_PATH = "/";

/** Blossom servers that store encrypted images. Same-origin `/blossom` unless configured. */
// The desktop app has no server of its own to proxy through, so it must be configured.
const servers = String(import.meta.env.VITE_BLOSSOM || ("__TAURI_INTERNALS__" in window ? "" : "/blossom"))
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

const pick = (list: string[]) => list[Math.floor(Math.random() * list.length)];
// The library site sends its result back to the window with this name, so it
// lands in this tab instead of a new one.
window.name ||= `driftboard-${crypto.randomUUID()}`;

type Adapter = Parameters<typeof useHandleLibrary>[0] extends infer O
  ? O extends { adapter: infer A }
    ? A
    : never
  : never;

const library = {
  load: async () => {
    const row = await db.library.get("items");
    return row ? { libraryItems: row.items } : null;
  },
  save: async ({ libraryItems }: { libraryItems: unknown }) => {
    await db.library.put({ id: "items", items: libraryItems });
  },
} as Adapter;

const savedName =
  localStorage.getItem("name") ??
  `${pick(["Amber", "Calm", "Swift", "Quiet", "Bright"])} ${pick(["Otter", "Heron", "Fox", "Lynx", "Wren"])}`;
localStorage.setItem("name", savedName);

export function App() {
  const [api, setApi] = useState<Api | null>(null);
  useHandleLibrary({ excalidrawAPI: api, adapter: library });
  const [loaded, setLoaded] = useState(false);
  const [blank, setBlank] = useState(true);
  const [role, setRole] = useState<"hosting" | "joined" | "starting">("starting");
  const [peers, setPeers] = useState(0);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [shareable, setShareable] = useState(false);
  const [name, setName] = useState(savedName);

  const worker = useRef<Worker | null>(null);
  const bridge = useRef(new Bridge());
  const snapshot = useRef<Extract<FromWorker, { type: "board" }> | null>(null);
  const apply = useRef(() => {});
  const others = useRef(new Map<string, Presence & { seen: number }>());
  const showOthers = useRef(() => {});
  const mine = useRef<Presence>({ x: 0, y: 0, name: savedName, down: false, selected: [] });
  const sent = useRef(0);
  const link = useRef("");
  const editor = useRef<Api | null>(null);
  const pending = useRef(0);
  const board = useRef("");
  const noting = useRef(0);
  const files = useRef<FileSync | null>(null);
  /** Images that arrived before the editor was ready. */
  const early = useRef<BinaryFile[]>([]);
  const [unsent, setUnsent] = useState(0);
  const [listing, setListing] = useState(false);
  const [slow, setSlow] = useState(false);
  const [network, setNetwork] = useState<{ id: string; links: Link[] }>({ id: "", links: [] });
  const [inspecting, setInspecting] = useState(false);

  // Reaching the creator takes a while, so do not report failure straight away.
  useEffect(() => {
    setSlow(false);
    if (role !== "joined" || peers) return;
    const timer = setTimeout(() => setSlow(true), 45_000);
    return () => clearTimeout(timer);
  }, [role, peers]);

  const post = (message: ToWorker) => worker.current?.postMessage(message);
  const announce = () => post({ type: "presence", state: mine.current });

  /** Writes what changed in the editor to the document. */
  const flush = () => {
    clearTimeout(pending.current);
    pending.current = 0;
    const elements = editor.current?.getSceneElementsIncludingDeleted();
    const batch = elements && bridge.current.local(elements as unknown as Element[]);
    if (batch) post({ type: "upsert", ...batch });
  };

  /** Writes pending edits and asks the worker to save before the tab goes. */
  const leave = () => {
    flush();
    post({ type: "flush" });
  };

  /** Updates this board's entry in the list, once changes settle. */
  const note = () => {
    noting.current ||= window.setTimeout(async () => {
      noting.current = 0;
      // Before the first snapshot the editor is empty only because it is loading.
      if (!board.current || !snapshot.current || !editor.current) return;
      const elements = editor.current.getSceneElements();
      const preview = elements.length
        ? (await exportToCanvas({ elements, files: null, maxWidthOrHeight: 240 })).toDataURL()
        : "";
      await remember(board.current, link.current, preview);
    }, 1500);
  };

  useEffect(() => {
    // Do not lose the last moments of a stroke when the tab closes.
    addEventListener("pagehide", leave);
    const w = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
    worker.current = w;
    w.onmessage = ({ data }: MessageEvent<FromWorker>) => {
      if (data.type === "ready") {
        link.current = data.ticket;
        localStorage.setItem("last", data.ticket);
        setShareable(hasRelay(data.ticket));
        void boardId(data.ticket).then((id) => {
          board.current = id;
          note();
          // The host reports `ready` again once its relay connects; keep the same state.
          if (files.current) return;
          files.current = new FileSync({
            board: id,
            boardKey: data.ticket.split("|")[2] ?? "",
            servers,
            store: {
              get: (key) => db.files.get(key),
              put: (file) => db.files.put(file),
              notUploaded: () => db.files.filter((f) => !f.uploaded).toArray(),
            },
            publish: (name, fields) => post({ type: "upsert", ...bridge.current.extra([[name, fields]]) }),
            show: (list) => (editor.current ? editor.current.addFiles(list as never) : early.current.push(...list)),
            waiting: setUnsent,
          });
          void files.current.resume();
          // The first snapshot may have arrived before this existed.
          if (snapshot.current) files.current.remote(snapshot.current.elements);
        });
        history.replaceState(null, "", `#${encodeURIComponent(data.ticket)}`);
        setRole(data.host ? "hosting" : "joined");
      } else if (data.type === "board") {
        snapshot.current = data;
        files.current?.remote(data.elements);
        setLoaded(true);
        setBlank(!Object.keys(data.elements).length);
        apply.current();
        note();
      } else if (data.type === "peers") {
        setPeers(data.count);
        if (data.count) setError("");
      } else if (data.type === "network") {
        setNetwork(data);
      } else if (data.type === "presence") {
        others.current.set(data.peer, { ...data.state, seen: Date.now() });
        showOthers.current();
      } else {
        setError(data.message);
      }
    };
    // A library being added is not a board link: stay on the last board.
    const adding = location.hash.startsWith("#addLibrary");
    const ticket = adding
      ? localStorage.getItem("last")
      : decodeURIComponent(location.hash.slice(1)) || null;
    const copy = (!ticket && sessionStorage.getItem("copy")) || undefined;
    sessionStorage.removeItem("copy");
    w.postMessage({ type: "open", ticket, copy } satisfies ToWorker);
    // Another board's link pasted into this tab.
    const reload = (event: HashChangeEvent) => {
      if (!event.newURL.includes("#addLibrary")) location.reload();
    };
    addEventListener("hashchange", reload);
    return () => {
      removeEventListener("hashchange", reload);
      removeEventListener("pagehide", leave);
      files.current?.close();
      w.terminate();
    };
  }, []);

  useEffect(() => {
    if (!api) return;
    editor.current = api;
    if (early.current.length) api.addFiles(early.current.splice(0) as never);
    apply.current = () => {
      if (!snapshot.current) return;
      const { seq, elements } = snapshot.current;
      const current = api.getSceneElementsIncludingDeleted() as unknown as Element[];
      const next = bridge.current.remote(seq, elements, current);
      if (!next) return;
      // Another peer may omit fields the editor requires, which crashes it. Fill in
      // defaults, leaving untouched elements as the same objects.
      const untouched = new Set(current);
      const safe = next.map((element) =>
        untouched.has(element)
          ? element
          : (restoreElements([element as never], null)[0] ?? element),
      );
      api.updateScene({
        elements: safe as never,
        // Other people's edits stay out of this user's undo history.
        captureUpdate: CaptureUpdateAction.NEVER,
      });
      // Bring a board that just arrived into view. Never move the view under a stroke.
      if (!current.length) api.scrollToContent();
    };
    showOthers.current = () => {
      const collaborators: Collaborators = new Map();
      for (const [peer, state] of others.current) {
        collaborators.set(peer as never, {
          socketId: peer as never,
          username: state.name,
          pointer: { x: state.x, y: state.y, tool: "pointer" },
          button: state.down ? "down" : "up",
          selectedElementIds: Object.fromEntries(state.selected.map((id) => [id, true as const])),
        });
      }
      api.updateScene({ collaborators });
    };
    apply.current();

    // Repeating our state keeps us visible; silent peers are dropped.
    const timer = setInterval(() => {
      announce();
      for (const [peer, state] of others.current) {
        if (Date.now() - state.seen > 8000) others.current.delete(peer);
      }
      showOthers.current();
    }, 3000);
    return () => clearInterval(timer);
  }, [api]);

  const status =
    role === "starting"
      ? "Starting…"
      : !shareable
        ? role === "hosting"
          ? "Connecting to relay…"
          : "Bad link"
        : peers
          ? `${peers} connected`
          : role === "hosting"
            ? "Only you"
            : slow
              ? "Creator unreachable"
              : "Connecting…";

  const loading = !loaded
    ? "Opening board…"
    : role === "joined" && !peers && blank && !slow
      ? "Fetching the board from its creator…"
      : "";

  return (
    <>
    {loading && (
      <div className="loading" role="status">
        <span />
        {loading}
      </div>
    )}
    {inspecting && (
      <Network
        {...network}
        role={role}
        relay={link.current.split("|")[1] ?? ""}
        onClose={() => setInspecting(false)}
        names={new Map([...others.current].map(([peer, state]) => [peer, state.name]))}
      />
    )}
    {listing && <Boards current={board.current} onClose={() => setListing(false)} />}
    <Excalidraw
      excalidrawAPI={setApi}
      autoFocus
      handleKeyboardGlobally
      isCollaborating={peers > 0}
      UIOptions={{ canvasActions: { loadScene: false } }}
      onChange={(_, state, binary) => {
        files.current?.local(binary as never);
        document.documentElement.dataset.theme = state.theme;
        // Batched: the editor reports every pointer move.
        pending.current ||= window.setTimeout(flush, 60);
        note();
        // Capped so a large selection still fits in one presence message.
        const selected = Object.keys(state.selectedElementIds).slice(0, 15);
        if (selected.join() !== mine.current.selected.join()) {
          mine.current = { ...mine.current, selected };
          announce();
        }
      }}
      onPointerUpdate={({ pointer, button }) => {
        const down = button === "down";
        const pressed = down !== mine.current.down;
        mine.current = { ...mine.current, x: pointer.x, y: pointer.y, down };
        if (!pressed && Date.now() - sent.current < 50) return;
        sent.current = Date.now();
        announce();
      }}
      renderTopRightUI={() => (
        <div className="share">
          <button
            type="button"
            className="status"
            data-state={error ? "error" : peers ? "online" : role === "hosting" && shareable ? "alone" : "waiting"}
            title={error || (unsent ? `${unsent} image${unsent > 1 ? "s" : ""} not uploaded yet` : "Show network")}
            aria-expanded={inspecting}
            onClick={() => setInspecting(!inspecting)}
          >
            {status}
          </button>
          {role === "joined" && !peers && (slow || !shareable) && (
            <button
              type="button"
              title="Start a new board from this saved copy, with you as creator"
              onClick={() => {
                sessionStorage.setItem("copy", board.current);
                newBoard();
              }}
            >
              Host a copy
            </button>
          )}
          <input
            aria-label="Your name"
            title="Your name, as others see it"
            value={name}
            maxLength={40}
            onChange={(event) => {
              const value = event.target.value;
              setName(value);
              localStorage.setItem("name", value);
              mine.current = { ...mine.current, name: value };
              announce();
            }}
          />
          <button type="button" title="My boards" onClick={() => setListing(true)}>
            {BoardsIcon}
            <span className="label">Boards</span>
          </button>
          <button type="button" className="icon" title="New board" aria-label="New board" onClick={newBoard}>
            {PlusIcon}
          </button>
          <button
            type="button"
            className="primary"
            disabled={!shareable}
            onClick={async () => {
              await navigator.clipboard.writeText(shareLink(link.current));
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            }}
          >
            {copied ? CheckIcon : LinkIcon}
            {copied ? "Copied" : "Share"}
          </button>
        </div>
      )}
    />
    </>
  );
}
