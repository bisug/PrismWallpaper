import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

// https://vite.dev/config/
// base './' plus a single inlined HTML file: dist/index.html works when
// opened directly (file://), from any static server, and via `vite preview`.
export default defineConfig({
  base: "./",
  plugins: [react(), viteSingleFile()],
});
