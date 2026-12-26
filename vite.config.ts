import { readFileSync } from "node:fs";
import { defineConfig } from "vite";

const pkg = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")) as { version: string };

// percorsi relativi: la build funziona in qualunque cartella (GitHub Pages compreso)
export default defineConfig({
  base: process.env.BASE ?? "./",
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
});
