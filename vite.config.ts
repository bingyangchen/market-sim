import { defineConfig } from "vite";

// GitHub Pages serves this project repo at https://<user>.github.io/market-sim/,
// so production builds must reference assets from that subpath. Dev stays at "/".
export default defineConfig(({ command, isPreview }) => ({
  base: command === "build" || isPreview ? "/market-sim/" : "/",
}));
