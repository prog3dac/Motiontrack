// Genera le icone PNG dell'app da tools/icona.svg. Serve Playwright; uso: node tools/icone.mjs
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";

const { chromium } = createRequire(import.meta.url)("playwright");
const svg = readFileSync(new URL("./icona.svg", import.meta.url), "utf8");
// fondo pieno, senza angoli: li taglia il sistema, che può togliere anche il bordo (scale < 1 tiene il segno al sicuro)
const full = (scale) => svg.replace(' rx="112"', "")
  .replace('<g id="segno">', `<g id="segno" transform="translate(256 256) scale(${scale}) translate(-256 -256)">`);
const browser = await chromium.launch();
const page = await browser.newPage();
for (const [name, size, src] of [
  ["icon-192", 192, svg], ["icon-512", 512, svg], ["icon-maskable-512", 512, full(0.78)], ["apple-touch-icon", 180, full(0.9)],
]) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<style>body{margin:0}svg{display:block;width:100vw;height:100vh}</style>${src}`);
  await page.screenshot({ path: new URL(`../public/icons/${name}.png`, import.meta.url).pathname, omitBackground: true });
}
await browser.close();
