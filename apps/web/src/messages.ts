export type ShapeType = "rect" | "ellipse" | "arrow" | "draw" | "text";

export interface Shape {
  type: ShapeType;
  x: number;
  y: number;
  width: number;
  height: number;
  /** `[x, y]` pairs relative to the origin, for arrows and freehand strokes. */
  points?: [number, number][];
  color: string;
  text?: string;
  /** Z-order; equal values are ordered by shape id. */
  index: string;
  isDeleted: boolean;
}

export type Change = [id: string, fields: Partial<Shape>];

export type ToWorker =
  | { type: "open"; ticket: string | null }
  | { type: "upsert"; seq: number; changes: Change[] }
  | { type: "cursor"; x: number; y: number };

export type FromWorker =
  | { type: "ready"; ticket: string; host: boolean }
  /** `seq` is the last local batch included in this snapshot. */
  | { type: "board"; seq: number; shapes: Record<string, Shape> }
  | { type: "peers"; count: number }
  | { type: "cursor"; peer: string; x: number; y: number }
  | { type: "error"; message: string };
