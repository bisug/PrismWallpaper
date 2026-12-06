// Build-time SSR: after `vite build` produces the single-file dist,
// render App on the server (via Vite's SSR module runner) and inject the
// markup into #root. The shipped file therefore contains the full page
// HTML before any JavaScript runs; main.jsx hydrates it in place.
import { readFileSync, writeFileSync } from "node:fs";
import { createServer } from "vite";

const distPath = new URL("../dist/index.html", import.meta.url);
const template = readFileSync(distPath, "utf8");
if (!/<div id="root">\s*<\/div>/.test(template)) {
  throw new Error("prerender: #root placeholder not found in dist/index.html");
}

const vite = await createServer({
  appType: "custom",
  logLevel: "error",
  server: { middlewareMode: true },
});
try {
  const mod = await vite.ssrLoadModule("/src/entry-server.jsx");
  const html = mod.render();
  // Preload the first hero photo in <head>: it is the LCP element and the
  // browser would otherwise discover it only after parsing body + CSS.
  // (Matches HOT_PICKS[0]: first curated record of the first category.)
  const curated = JSON.parse(
    readFileSync(new URL("../src/lib/curated.json", import.meta.url), "utf8"),
  );
  const hero = curated.find((w) => w.category === "nature") ?? curated[0];
  const heroUrl = hero.file.replace(/&/g, "&amp;");
  const preload = `<link rel="preload" as="image" fetchpriority="high" href="${heroUrl}">`;
  const out = template
    .replace(/<div id="root">\s*<\/div>/, `<div id="root" data-ssr="true">${html}</div>`)
    .replace("</head>", `${preload}</head>`);
  writeFileSync(distPath, out);
  console.log(
    `prerendered ${(html.length / 1024).toFixed(1)}KB of server HTML into dist/index.html`,
  );
} finally {
  await vite.close();
}
