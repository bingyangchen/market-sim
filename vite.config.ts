import { defineConfig } from "vite";

// index.html lives in src/, so Vite roots there. The build still emits to dist/
// at the repo root (outside root, hence emptyOutDir) for GitHub Pages.
//
// GitHub Pages serves this project repo at https://<user>.github.io/market-sim/,
// so production builds must reference assets from that subpath. Dev stays at "/".
export default defineConfig(({ command, isPreview }) => ({
  root: "src",
  base: command === "build" || isPreview ? "/market-sim/" : "/",
  build: { outDir: "../dist", emptyOutDir: true },
}));
