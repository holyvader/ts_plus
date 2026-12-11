import { transformWithOxc, type Plugin } from "vite";
import { EXTENSION, transpile } from "./index.js";

/**
 * Vite plugin: lets a Vite project import `.tsplus` files.
 *
 *   // vite.config.ts
 *   import tsPlus from "ts-plus/vite";
 *   export default defineConfig({ plugins: [tsPlus()] });
 *
 * `.tsplus` is added to `resolve.extensions`, so `import { x } from "./foo"`
 * finds `foo.tsplus`.
 */
export default function tsPlus(): Plugin {
  return {
    name: "ts-plus",
    enforce: "pre",

    config(userConfig) {
      const defaults = [".mjs", ".js", ".mts", ".ts", ".jsx", ".tsx", ".json"];
      const extensions = userConfig.resolve?.extensions ?? defaults;
      return { resolve: { extensions: [...extensions, EXTENSION] } };
    },

    async transform(code, id) {
      const path = id.split("?", 1)[0];
      if (!path.endsWith(EXTENSION)) return null;

      const ts = transpile(code, { filename: path });
      // TS+ -> TS here; Oxc then strips the types (TS -> JS) and chains the source maps.
      const js = await transformWithOxc(ts.code, path, { lang: "ts", sourcemap: true }, ts.map);
      return { code: js.code, map: js.map };
    },
  };
}
