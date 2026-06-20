import { defineConfig } from "vite";

// GitHub Pages serves this project repo at https://<user>.github.io/market-sim/,
// so production builds must reference assets from that subpath.
export default defineConfig(({ command, isPreview }) => ({
  root: "src",
  base: command === "build" || isPreview ? "/market-sim/" : "/",
  build: { outDir: "../dist", emptyOutDir: true },
}));
