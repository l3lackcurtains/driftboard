import { createRoot } from "react-dom/client";
import { registerSW } from "virtual:pwa-register";
import "@excalidraw/excalidraw/index.css";
import { App } from "./App";
import "./style.css";

createRoot(document.getElementById("root")!).render(<App />);
// Reloads the page as soon as a new version has been cached.
registerSW({ immediate: true });
