import Konva from "konva";
import getStroke from "perfect-freehand";
import type { Doc } from "./doc";
import type { Shape, ShapeType } from "./messages";

export type Tool = "select" | "hand" | ShapeType;

const STROKE = 2;
const FONT_SIZE = 20;

/** Konva rendering and pointer tools for one board. */
export class Canvas {
  color = "#1e1e1e";
  private tool: Tool = "select";
  private stage: Konva.Stage;
  private layer = new Konva.Layer();
  private cursorLayer = new Konva.Layer({ listening: false });
  private cursors = new Map<string, { node: Konva.Circle; seen: number }>();
  private lastSent = 0;
  private position: { x: number; y: number } | null = null;
  private handles = new Konva.Transformer({ rotateEnabled: false, flipEnabled: false });
  private nodes = new Map<string, Konva.Shape>();
  private selected: string | null = null;
  private draft: { shape: Shape; node: Konva.Shape; startX: number; startY: number } | null = null;
  private editor: { id: string; input: HTMLTextAreaElement } | null = null;
  private abort = new AbortController();

  constructor(
    private container: HTMLDivElement,
    private doc: Doc,
    private onTool: (tool: Tool) => void,
    private onCursor: (x: number, y: number) => void,
  ) {
    this.stage = new Konva.Stage({ container, width: innerWidth, height: innerHeight });
    this.layer.add(this.handles);
    this.stage.add(this.layer, this.cursorLayer);
    this.bind();
  }

  destroy() {
    this.abort.abort();
    this.editor?.input.remove();
    this.stage.destroy();
  }

  setTool(tool: Tool) {
    this.tool = tool;
    this.stage.draggable(tool === "hand");
    if (tool !== "select") this.select(null);
    for (const node of this.nodes.values()) node.draggable(tool === "select");
    this.onTool(tool);
  }

  setColor(color: string) {
    this.color = color;
    if (this.selected) {
      this.doc.change(this.selected, { color });
      this.render();
    }
  }

  showCursor(peer: string, x: number, y: number) {
    let cursor = this.cursors.get(peer);
    if (!cursor) {
      const hue = parseInt(peer.slice(0, 4), 16) % 360;
      const node = new Konva.Circle({ radius: 6, fill: `hsl(${hue} 75% 45%)`, stroke: "#fff" });
      this.cursorLayer.add(node);
      cursor = { node, seen: 0 };
      this.cursors.set(peer, cursor);
    }
    cursor.seen = Date.now();
    cursor.node.position({ x, y });
    const scale = 1 / this.stage.scaleX();
    cursor.node.scale({ x: scale, y: scale });
    // Cursors pan and zoom with the board.
    this.cursorLayer.batchDraw();
  }

  /** Saves the whole board as a PNG file. */
  exportPng() {
    if (this.nodes.size === 0) return;
    this.select(null);
    const box = this.layer.getClientRect();
    const pad = 20;
    const source = this.layer.toCanvas({
      x: box.x - pad,
      y: box.y - pad,
      width: box.width + pad * 2,
      height: box.height + pad * 2,
      pixelRatio: 2,
    });
    const out = document.createElement("canvas");
    out.width = source.width;
    out.height = source.height;
    const context = out.getContext("2d")!;
    context.fillStyle = "#fff";
    context.fillRect(0, 0, out.width, out.height);
    context.drawImage(source, 0, 0);
    const link = document.createElement("a");
    link.href = out.toDataURL("image/png");
    link.download = "driftboard.png";
    link.click();
  }

  /** Brings the stage in line with the document. */
  render() {
    const visible = this.doc.visible();
    const keep = new Set(visible.map(([id]) => id));
    for (const [id, node] of this.nodes) {
      if (keep.has(id)) continue;
      node.destroy();
      this.nodes.delete(id);
    }
    for (const [id, shape] of visible) {
      let node = this.nodes.get(id);
      if (!node) {
        node = this.create(shape.type);
        node.id(id);
        this.watch(node);
        this.layer.add(node);
        this.nodes.set(id, node);
      }
      // Do not fight the pointer while the user is moving this shape.
      if (!node.isDragging() && !this.handles.isTransforming()) update(node, shape);
      node.visible(this.editor?.id !== id);
      node.moveToTop();
    }
    if (this.selected && !keep.has(this.selected)) this.select(null);
    this.handles.moveToTop();
    this.handles.forceUpdate();

    const editing = this.editor && this.doc.shapes.get(this.editor.id);
    if (this.editor && editing && editing.text !== this.editor.input.value) {
      const { input } = this.editor;
      const at = input.selectionStart;
      input.value = editing.text ?? "";
      input.setSelectionRange(at, at);
    }
  }

  private create(type: ShapeType): Konva.Shape {
    const base = { draggable: this.tool === "select" };
    switch (type) {
      case "rect":
        return new Konva.Rect(base);
      case "ellipse":
        return new Konva.Ellipse({ ...base, radiusX: 0, radiusY: 0 });
      case "arrow":
        return new Konva.Arrow({ ...base, points: [] });
      case "draw":
        return new Konva.Line({ ...base, points: [], closed: true });
      case "text":
        return new Konva.Text({ ...base, fontSize: FONT_SIZE });
    }
  }

  private watch(node: Konva.Shape) {
    node.on("dragend", () => {
      const shape = this.doc.shapes.get(node.id());
      if (!shape) return;
      // Konva positions ellipses by their centre.
      const dx = shape.type === "ellipse" ? shape.width / 2 : 0;
      const dy = shape.type === "ellipse" ? shape.height / 2 : 0;
      this.doc.change(node.id(), { x: node.x() - dx, y: node.y() - dy });
      this.render();
    });
    node.on("transformend", () => {
      const shape = this.doc.shapes.get(node.id());
      if (!shape) return;
      const sx = node.scaleX();
      const sy = node.scaleY();
      node.scale({ x: 1, y: 1 });
      const width = shape.width * sx;
      const height = shape.height * sy;
      const centred = shape.type === "ellipse";
      this.doc.change(node.id(), {
        x: node.x() - (centred ? width / 2 : 0),
        y: node.y() - (centred ? height / 2 : 0),
        width,
        height,
        ...(shape.points && { points: shape.points.map(([x, y]) => [x * sx, y * sy]) }),
      });
      this.render();
    });
    node.on("dblclick dbltap", () => {
      if (this.doc.shapes.get(node.id())?.type === "text") this.edit(node.id());
    });
  }

  private select(id: string | null) {
    this.selected = id;
    const node = id ? this.nodes.get(id) : undefined;
    this.handles.nodes(node ? [node] : []);
    // Text boxes are sized by their content.
    this.handles.resizeEnabled(node?.getClassName() !== "Text");
  }

  private point() {
    return this.stage.getRelativePointerPosition() ?? { x: 0, y: 0 };
  }

  private bind() {
    const { signal } = this.abort;
    this.stage.on("pointerdown", (e) => {
      if (this.editor || this.tool === "hand") return;
      if (this.tool === "select") {
        if (e.target === this.stage) this.select(null);
        else if (e.target.getParent() !== this.handles) this.select(e.target.id());
        return;
      }
      const { x, y } = this.point();
      if (this.tool === "text") {
        // Keep the browser from moving focus away from the new editor.
        e.evt.preventDefault();
        const id = this.add({ ...this.blank("text", x, y), text: "" });
        this.setTool("select");
        this.edit(id);
        return;
      }
      const shape = this.blank(this.tool, x, y);
      if (this.tool === "arrow" || this.tool === "draw") shape.points = [[0, 0]];
      const node = this.create(this.tool);
      node.listening(false);
      update(node, shape);
      this.layer.add(node);
      this.draft = { shape, node, startX: x, startY: y };
    });

    // Resending while idle keeps this cursor visible to others.
    const timer = window.setInterval(() => {
      if (this.position) this.onCursor(this.position.x, this.position.y);
      for (const [peer, { node, seen }] of this.cursors) {
        if (Date.now() - seen < 8000) continue;
        node.destroy();
        this.cursors.delete(peer);
      }
    }, 3000);
    signal.addEventListener("abort", () => clearInterval(timer));

    this.stage.on("pointermove", () => {
      this.position = this.point();
      if (Date.now() - this.lastSent > 50) {
        this.lastSent = Date.now();
        this.onCursor(this.position.x, this.position.y);
      }
      if (!this.draft) return;
      const { shape, node, startX, startY } = this.draft;
      const { x, y } = this.point();
      const dx = x - startX;
      const dy = y - startY;
      if (shape.type === "draw") shape.points!.push([dx, dy]);
      else if (shape.type === "arrow") shape.points = [[0, 0], [dx, dy]];
      else {
        shape.x = Math.min(x, startX);
        shape.y = Math.min(y, startY);
      }
      shape.width = Math.abs(dx);
      shape.height = Math.abs(dy);
      update(node, shape);
    });

    // On the window, so releasing outside the canvas still finishes the shape.
    window.addEventListener(
      "pointerup",
      () => {
        if (!this.draft) return;
        const { shape, node } = this.draft;
        this.draft = null;
        node.destroy();
        const moved = shape.width > 3 || shape.height > 3 || (shape.points?.length ?? 0) > 2;
        if (!moved) return;
        this.add(shape);
        if (shape.type !== "draw") this.setTool("select");
      },
      { signal },
    );

    this.stage.on("wheel", (e) => {
      e.evt.preventDefault();
      const pointer = this.stage.getPointerPosition()!;
      const origin = this.point();
      const scale = Math.min(8, Math.max(0.1, this.stage.scaleX() * 0.999 ** e.evt.deltaY));
      this.stage.scale({ x: scale, y: scale });
      this.stage.position({ x: pointer.x - origin.x * scale, y: pointer.y - origin.y * scale });
    });

    window.addEventListener(
      "resize",
      () => this.stage.size({ width: innerWidth, height: innerHeight }),
      { signal },
    );

    const tools: Record<string, Tool> = {
      v: "select",
      h: "hand",
      r: "rect",
      o: "ellipse",
      a: "arrow",
      p: "draw",
      t: "text",
    };
    window.addEventListener(
      "keydown",
      (e) => {
        if (this.editor) return;
        if ((e.ctrlKey || e.metaKey) && e.key === "z") {
          e.preventDefault();
          if (this.doc.undo()) this.render();
        } else if ((e.key === "Delete" || e.key === "Backspace") && this.selected) {
          this.doc.change(this.selected, { isDeleted: true });
          this.render();
        } else if (!e.ctrlKey && !e.metaKey && tools[e.key]) {
          this.setTool(tools[e.key]);
        }
      },
      { signal },
    );
  }

  private blank(type: ShapeType, x: number, y: number): Shape {
    return {
      type,
      x,
      y,
      width: 0,
      height: 0,
      color: this.color,
      index: Date.now().toString(36).padStart(9, "0"),
      isDeleted: false,
    };
  }

  private add(shape: Shape): string {
    const id = crypto.randomUUID();
    this.doc.change(id, shape);
    this.render();
    return id;
  }

  /** A textarea over the canvas; each keystroke is written so typing merges. */
  private edit(id: string) {
    const shape = this.doc.shapes.get(id);
    if (!shape) return;
    this.select(null);
    const input = document.createElement("textarea");
    const scale = this.stage.scaleX();
    input.value = shape.text ?? "";
    input.className = "editor";
    input.style.left = `${this.stage.x() + shape.x * scale}px`;
    input.style.top = `${this.stage.y() + shape.y * scale}px`;
    input.style.fontSize = `${FONT_SIZE * scale}px`;
    input.style.color = shape.color;
    this.editor = { id, input };
    this.container.append(input);
    input.focus();
    input.addEventListener("input", () => this.doc.change(id, { text: input.value }, false));
    input.addEventListener("keydown", (e) => {
      if (e.key === "Escape") input.blur();
    });
    input.addEventListener("blur", () => {
      this.editor = null;
      input.remove();
      if (!input.value.trim()) this.doc.change(id, { isDeleted: true }, false);
      this.render();
    });
    this.render();
  }
}

function update(node: Konva.Shape, s: Shape) {
  const line = { stroke: s.color, strokeWidth: STROKE, hitStrokeWidth: 16 };
  const points = s.points ?? [];
  if (node instanceof Konva.Rect) {
    node.setAttrs({ ...line, x: s.x, y: s.y, width: s.width, height: s.height, fill: "transparent" });
  } else if (node instanceof Konva.Ellipse) {
    node.setAttrs({
      ...line,
      x: s.x + s.width / 2,
      y: s.y + s.height / 2,
      radiusX: s.width / 2,
      radiusY: s.height / 2,
      fill: "transparent",
    });
  } else if (node instanceof Konva.Arrow) {
    node.setAttrs({ ...line, x: s.x, y: s.y, fill: s.color, points: points.flat() });
  } else if (node instanceof Konva.Line) {
    const outline = getStroke(points, { size: STROKE * 3, thinning: 0.5 });
    node.setAttrs({ x: s.x, y: s.y, fill: s.color, points: outline.flat() });
  } else if (node instanceof Konva.Text) {
    node.setAttrs({ x: s.x, y: s.y, fill: s.color, text: s.text ?? "" });
  }
}
