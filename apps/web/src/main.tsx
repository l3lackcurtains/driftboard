import { render } from "@solidjs/web";
import { App } from "./App";
import "./style.css";

// A different link means a different board: start over.
window.addEventListener("hashchange", () => location.reload());

render(() => <App />, document.getElementById("root")!);
