import { defineConfig } from "vite";
// Self-reference to this package; run `npm run build` in the repo root first.
import tsPlus from "ts-plus/vite";

export default defineConfig({
  plugins: [tsPlus()],
});
