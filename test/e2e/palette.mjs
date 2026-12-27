// Prova della palette a scomparsa: chiusura, riapertura, vista ferma, scelta ricordata. Uso come editor.mjs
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
const ready = () => page.waitForFunction(() => document.body.dataset.ready === "1");
const visible = () => page.locator("#palette").isVisible();
const rail = (n) => page.locator(`[data-rail="${n}"]`);
// due fotogrammi: il controllo della larghezza del foglio è già passato
const settle = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const matrix = async () => { await settle(); return page.evaluate(() => { const m = document.querySelector("#viewport").getScreenCTM(); return [m.a, m.e, m.f].map((v) => Math.round(v * 100) / 100); }); };
const width = () => page.evaluate(() => document.querySelector("#canvas").clientWidth);

await page.goto(url);
await ready();
await page.selectOption("#examples", "biella");
assert.equal(await visible(), true);
await page.click('[data-act="zoom-in"]');
const before = await matrix(), w = await width();
await shot("palette-aperta");

// clic sulla sezione aperta: si nasconde, il foglio si allarga e il disegno non si muove
await rail("draw").click();
assert.equal(await visible(), false);
assert.equal(await width(), w + 236);
assert.deepEqual(await matrix(), before);
assert.equal(await rail("draw").getAttribute("aria-expanded"), "false");
await shot("palette-nascosta");

// i tasti degli strumenti non la riaprono
await page.keyboard.press("a");
assert.equal(await visible(), false);
assert.equal(await page.locator("#canvas.tool").count(), 1);
await page.keyboard.press("Escape");

// la scelta resta dopo aver ricaricato, e anche passando da Simula
await page.reload();
await ready();
assert.equal(await visible(), false);
await page.click('[data-act="mode-sim"]');
await page.click('[data-act="mode-draw"]');
assert.equal(await visible(), false);
assert.equal(await rail("draw").isVisible(), true);

// una sezione qualsiasi la riapre; un'altra sezione la cambia senza chiuderla
const hidden = await matrix();
await rail("ready").click();
assert.equal(await visible(), true);
assert.deepEqual(await matrix(), hidden);
assert.match(await page.textContent("#palette"), /Meccanismi pronti/);
await rail("draw").click();
assert.equal(await visible(), true);
assert.equal(await rail("draw").getAttribute("aria-expanded"), "true");
assert.equal(await rail("ready").getAttribute("aria-expanded"), "false");

// il tasto L apre e chiude la finestra dei livelli senza toccare la palette
await rail("draw").click();
await page.keyboard.press("l");
assert.equal(await visible(), false);
assert.equal(await page.locator("#layers-window").isVisible(), true);
await page.keyboard.press("l");
assert.equal(await page.locator("#layers-window").isVisible(), false);
await rail("draw").click();
assert.equal(await visible(), true);

// finestra stretta: la barra resta e il foglio usa lo spazio
await page.setViewportSize({ width: 800, height: 860 });
await rail("draw").click();
assert.equal(await visible(), false);
assert.equal(await width(), 800 - 56);

assert.deepEqual(errors, []);
await browser.close();
console.log("palette: ok");
