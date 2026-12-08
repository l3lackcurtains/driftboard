import solid from "@solidjs/vite-plugin";
import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  plugins: [
    solid(),
    // Precache everything, including the worker and the wasm module, so the
    // app opens with no network.
    VitePWA({
      registerType: "autoUpdate",
      injectRegister: "script-defer",
      workbox: {
        globPatterns: ["**/*.{js,css,html,wasm}"],
        maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
      },
      manifest: { name: "driftboard", short_name: "driftboard", display: "standalone" },
    }),
  ],
  worker: { format: "es" },
});
