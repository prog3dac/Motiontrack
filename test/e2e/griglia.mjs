// Prova della griglia a righe: passo uguale all'aggancio, righe marcate, vista spostata, Mostra. Uso come editor.mjs
import { createRequire } from "node:module";
import assert from "node:assert/strict";

const { chromium } = createRequire(import.meta.url)("playwright");
const url = process.argv[2] || "http://127.0.0.1:4174/", shots = process.env.SHOTS;
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1440, height: 860 }, deviceScaleFactor: 2 })).newPage();
page.setDefaultTimeout(8000);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
const shot = async (n) => { if (shots) await page.screenshot({ path: `${shots}/${n}.png` }); };
/** posizioni in mm delle righe verticali e orizzontali, normali e marcate */
const lines = () => page.evaluate(() => {
  const m = document.querySelector("#viewport").transform.baseVal.consolidate().matrix;
  const read = (p) => ({
    x: [...p.getAttribute("d").matchAll(/M([\d.-]+) 0V/g)].map((q) => (q[1] - 0.5 - m.e) / m.a),
    y: [...p.getAttribute("d").matchAll(/M0 ([\d.-]+)H/g)].map((q) => (m.f - q[1] + 0.5) / m.a),
  });
  const [thin, main] = [...document.querySelectorAll("#grid path")].map(read);
  return { k: m.a, thin, main };
});
const check = async (step, every) => {
  const { k, thin, main } = await lines(), near = (v, s) => Math.abs(v - Math.round(v / s) * s) * k < 0.51;
  for (const a of ["x", "y"]) {
    assert.ok(main[a].length && thin[a].length);
    assert.ok(main[a].every((v) => near(v, every)), `marcate ogni ${every}`);
    assert.ok(thin[a].every((v) => near(v, step) && !near(v, every)), `righe ogni ${step}`);
    const all = [...thin[a], ...main[a]].sort((p, q) => p - q);
    assert.ok(all.slice(1).every((v, i) => Math.abs(v - all[i] - step) * k < 1.01), "nessuna riga manca");
  }
};

await page.goto(url);
await page.waitForFunction(() => document.body.dataset.ready === "1");
await page.selectOption("#examples", "biella");
await shot("griglia-adattata");
await page.click('[data-act="zoom-reset"]');
await check(5, 50); // 2 pixel per mm
await shot("griglia-100");
for (let i = 0; i < 4; i++) await page.click('[data-act="zoom-in"]');
await check(2, 10); // 4,9 pixel per mm
await shot("griglia-vicina");
for (let i = 0; i < 4; i++) await page.click('[data-act="zoom-in"]');
await check(1, 10); // 11,9 pixel per mm
for (let i = 0; i < 12; i++) await page.click('[data-act="zoom-out"]');
await check(20, 100); // 0,8 pixel per mm
await page.click('[data-act="zoom-reset"]');

// un punto nuovo cade su un incrocio, e la griglia segue la vista spostata
const box = await page.locator("#canvas").boundingBox();
await page.mouse.move(box.x + 300, box.y + 300);
await page.mouse.down({ button: "middle" });
await page.mouse.move(box.x + 337, box.y + 311);
await page.mouse.up({ button: "middle" });
await check(5, 50);
await page.keyboard.press("t");
await page.mouse.click(box.x + 133, box.y + 97);
const p = await page.evaluate(() => { const d = JSON.parse(JSON.stringify([...document.querySelectorAll("#viewport circle")].map((c) => [c.getAttribute("cx"), c.getAttribute("cy")]))); return d; });
const m = await page.evaluate(() => { const q = document.querySelector("#viewport").transform.baseVal.consolidate().matrix; return [q.a, q.e, q.f]; });
const at = p.map(([x, y]) => [Number(x), Number(y)]).filter(([x, y]) => Math.hypot(x * m[0] + m[1] - 133, y * m[0] + m[2] - 97) < 10);
assert.ok(at.length, "punto creato");
assert.ok(at.every((q) => q.every((v) => v % 5 === 0)), "punto su un incrocio");

// scuro, e Mostra che la nasconde
await page.emulateMedia({ colorScheme: "dark" });
await shot("griglia-scura");
await page.locator("#view-filter-body").evaluate((e) => { e.closest("details").open = true; });
await page.getByLabel("Griglia", { exact: true }).uncheck();
assert.equal(await page.locator("#grid").isVisible(), false);

assert.deepEqual(errors, []);
await browser.close();
console.log("griglia: ok");
