import { createSignal, onSettled } from "solid-js";
import { Canvas, type Tool } from "./canvas";
import { Doc } from "./doc";
import type { FromWorker, ToWorker } from "./messages";

const TOOLS: [Tool, string, string][] = [
  ["select", "Select", "V"],
  ["hand", "Pan", "H"],
  ["rect", "Rectangle", "R"],
  ["ellipse", "Ellipse", "O"],
  ["arrow", "Arrow", "A"],
  ["draw", "Draw", "P"],
  ["text", "Text", "T"],
];

export function App() {
  let container!: HTMLDivElement;
  let canvas: Canvas | undefined;
  const [tool, setTool] = createSignal<Tool>("select");
  const [link, setLink] = createSignal("");
  const [host, setHost] = createSignal(false);
  const [peers, setPeers] = createSignal(0);
  const [error, setError] = createSignal("");
  const [copied, setCopied] = createSignal(false);

  onSettled(() => {
    const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
    const post = (message: ToWorker) => worker.postMessage(message);
    const doc = new Doc((seq, changes) => post({ type: "upsert", seq, changes }));
    canvas = new Canvas(container, doc, setTool, (x, y) => post({ type: "cursor", x, y }));

    worker.onmessage = ({ data }: MessageEvent<FromWorker>) => {
      if (data.type === "ready") {
        history.replaceState(null, "", `#${encodeURIComponent(data.ticket)}`);
        setLink(location.href);
        setHost(data.host);
      } else if (data.type === "board") {
        if (doc.receive(data.seq, data.shapes)) canvas?.render();
      } else if (data.type === "cursor") {
        canvas?.showCursor(data.peer, data.x, data.y);
      } else if (data.type === "peers") {
        setPeers(data.count);
      } else {
        setError(data.message);
      }
    };
    post({ type: "open", ticket: decodeURIComponent(location.hash.slice(1)) || null });

    return () => {
      canvas?.destroy();
      worker.terminate();
    };
  });

  const status = () => {
    if (!link()) return error() || "connecting…";
    if (!host() && peers() === 0) return "host unreachable, retrying";
    return `${host() ? "hosting" : "joined"} · ${peers()} connected`;
  };

  const copy = async () => {
    await navigator.clipboard.writeText(link());
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <>
      <div ref={container} class="stage" />
      <div class="bar">
        {TOOLS.map(([name, label, key]) => (
          <button
            type="button"
            title={`${label} (${key})`}
            aria-pressed={tool() === name ? "true" : "false"}
            onClick={() => canvas?.setTool(name)}
          >
            {label}
          </button>
        ))}
        <input
          type="color"
          title="Colour"
          value="#1e1e1e"
          onChange={(e) => canvas?.setColor(e.currentTarget.value)}
        />
        <button type="button" title="Download as PNG" onClick={() => canvas?.exportPng()}>
          Export
        </button>
      </div>
      <div class="share">
        <span title={error()}>{status()}</span>
        <button
          type="button"
          title="Anyone with this link can view and edit"
          disabled={!link()}
          onClick={() => void copy()}
        >
          {copied() ? "Copied" : "Copy link"}
        </button>
      </div>
    </>
  );
}
