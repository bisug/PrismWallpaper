// Server entry: render the app to an HTML string at build time.
// scripts/prerender.mjs loads this through Vite's SSR runner and injects
// the markup into dist/index.html, so first paint ships real content and
// the client hydration in main.jsx attaches to existing DOM in place.
import { renderToString } from "react-dom/server";
import App from "./App.jsx";

export function render() {
  return renderToString(<App />);
}
