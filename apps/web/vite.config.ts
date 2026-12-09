import { cpSync } from "node:fs";
import { basename } from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
import { VitePWA } from "vite-plugin-pwa";

/** Serves Excalidraw's fonts from this origin, so no CDN is needed. */
function excalidrawFonts(): Plugin {
  return {
    name: "excalidraw-fonts",
    buildStart() {
      cpSync("node_modules/@excalidraw/excalidraw/dist/prod/fonts", "public/fonts", {
        recursive: true,
        // The 13 MB CJK font stays on Excalidraw's fallback CDN.
        filter: (path) => basename(path) !== "Xiaolai",
      });
    },
  };
}

export default defineConfig({
  define: { "process.env.IS_PREACT": JSON.stringify("false") },
  plugins: [
    react(),
    excalidrawFonts(),
    // Precache everything, including the worker and the wasm module, so the
    // app opens with no network.
    VitePWA({
      registerType: "autoUpdate",
      injectRegister: false,
      workbox: {
        skipWaiting: true,
        clientsClaim: true,
        globPatterns: ["**/*.{js,css,html,wasm,woff2,svg,png}"],
        maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
      },
      manifest: {
        name: "driftboard",
        short_name: "driftboard",
        display: "standalone",
        theme_color: "#6965DB",
        background_color: "#6965DB",
        icons: [
          { src: "pwa-192x192.png", sizes: "192x192", type: "image/png" },
          { src: "pwa-512x512.png", sizes: "512x512", type: "image/png" },
        ],
      },
    }),
  ],
  worker: { format: "es" },
});
