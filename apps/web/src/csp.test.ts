/// <reference types="node" />
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";

// Excalidraw's CJK font (Xiaolai, 13 MB) is deliberately not self-hosted
// (vite.config.ts) and loads from esm.sh at runtime instead. Both CSPs must
// allow that origin for fonts, or CJK text silently fails to render.
//
// This is the only test here that reads outside src/, so it opts into Node
// types locally instead of widening the app's browser-only tsconfig.
const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");

describe("Content-Security-Policy", () => {
  it("lets the web app's font-src reach Excalidraw's CJK font fallback", () => {
    const conf = readFileSync(join(root, "apps/web/security-headers.conf"), "utf8");
    expect(conf).toMatch(/font-src[^;"]*https:\/\/esm\.sh/);
  });

  it("lets the desktop app's font-src reach Excalidraw's CJK font fallback", () => {
    const conf = readFileSync(join(root, "apps/desktop/src-tauri/tauri.conf.json"), "utf8");
    expect(conf).toMatch(/font-src[^;"]*https:\/\/esm\.sh/);
  });
});
