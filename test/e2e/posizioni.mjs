// Ricerca da 3 posizioni nel browser. Uso: come editor.mjs
import { createRequire } from "node:module";
import assert from "node:assert/strict";

const { chromium } = createRequire(import.meta.url)("playwright");
const url = process.argv[2] || "http://127.0.0.1:4174/", shots = process.env.SHOTS;
const browser = await chromium.launch(), page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: shots ? 2 : 1 })).newPage();
page.setDefaultTimeout(5000);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
await page.goto(url); await page.waitForFunction(() => document.body.dataset.ready === "1");
const at = async (name) => Number((await page.getByLabel(name, { exact: true }).inputValue()).replace("−", "-").replace(",", "."));
const write = async (name, v) => { const f = page.getByLabel(name, { exact: true }); await f.fill(String(v)); await f.press("Enter"); await page.waitForTimeout(30); };
const press = (t) => page.click(`#palette button:has-text("${t}")`);
const box = await page.locator("#canvas").boundingBox(), P = (x, y) => [box.x + box.width / 2 + x, box.y + box.height / 2 + y];
const drag = async (a, b) => { await page.mouse.move(...P(...a)); await page.mouse.down(); await page.mouse.move(...P(...b), { steps: 5 }); await page.mouse.up(); };

// --- si disegnano le tre posizioni: la lunghezza è quella della prima
await page.click('[data-rail="synth"]'); await press("Disegna le posizioni");
await drag([-200, 150], [0, 150]); await page.waitForSelector('#palette button:has-text("Disegna la posizione 2")');
assert.equal(await page.locator(".m-pose").count(), 1);
await drag([-150, 40], [-50, -60]);
await page.mouse.click(...P(60, -60)); // senza trascinare: parallela alla seconda
assert.equal(await page.locator(".m-pose").count(), 3);
await page.click('#palette summary:has-text("Misure delle posizioni")');
const L = await at("Lunghezza del pezzo"); assert(L > 0); assert.equal(await at("Angolo posizione 1"), 0); assert.equal(await at("Angolo posizione 3"), await at("Angolo posizione 2"));
await write("Lunghezza del pezzo", 200); assert.equal(await at("Attacchi entro"), 100);
for (const [i, x, y, a] of [[1, 0, 0, 0], [2, 60, 90, 45], [3, 180, 120, 100]]) { await write(`X posizione ${i}`, x); await write(`Y posizione ${i}`, y); await write(`Angolo posizione ${i}`, a); }
assert.equal(await at("Angolo posizione 3"), 100);

// --- si correggono trascinando gli estremi
await page.click('[data-act="fit"]'); await press("Correggi trascinando");
const end = await page.locator("circle.m-pose-end").nth(4).boundingBox(), start = await page.locator(".m-pose").first().boundingBox();
await page.mouse.move(end.x + end.width / 2, end.y + end.height / 2); await page.mouse.down(); await page.mouse.move(end.x - 60, end.y + 20, { steps: 4 }); await page.mouse.up();
assert.notEqual(await at("Angolo posizione 3"), 100); assert.equal(await at("X posizione 3"), 180); await write("Angolo posizione 3", 100);
assert(start);

// --- ricerca, prova sul foglio, simulazione
await press("Cerca quadrilateri"); await page.waitForSelector('#palette .palette-title:has-text("Quadrilateri trovati")', { timeout: 15000 });
const items = page.locator("#palette .palette-item"); assert((await items.count()) >= 3); assert.match(await items.first().innerText(), /trasmissione minima \d+°.*motore \d+°/s);
await items.first().click(); await page.waitForTimeout(200);
const links = () => page.evaluate(() => document.querySelector("#status")?.textContent ?? "");
const count = await page.locator("#viewport .m-link, #viewport [data-link]").count();
await items.nth(1).click(); await page.waitForTimeout(200); assert.equal(await page.locator("#viewport .m-link, #viewport [data-link]").count(), count, "il secondo sostituisce il primo");
if (shots) await page.screenshot({ path: `${shots}/posizioni.png` });
await page.click('[data-act="mode-sim"]'); await page.waitForTimeout(200); assert.equal(await page.locator(".m-pose").count(), 3); assert.doesNotMatch(await links(), /blocca/i);
if (shots) await page.screenshot({ path: `${shots}/posizioni-sim.png` });
await page.click('[data-act="mode-draw"]');

// --- zona dei supporti: con una zona impossibile lo dice, poi si toglie
await press("Limita la zona dei supporti"); const c = await page.locator("#canvas").boundingBox();
await page.mouse.move(c.x + 20, c.y + 60); await page.mouse.down(); await page.mouse.move(c.x + 60, c.y + 90, { steps: 3 }); await page.mouse.up();
assert.equal(await page.locator(".m-zone").count(), 1); await press("Cerca quadrilateri");
await page.waitForSelector('#palette .panel-note:has-text("Nessun risultato")', { timeout: 15000 });
await press("Togli la zona"); assert.equal(await page.locator(".m-zone").count(), 0);

// --- la ricerca da traiettoria c'è ancora, e un foglio nuovo toglie le posizioni
assert.equal(await page.locator('#palette button:has-text("Disegna la traiettoria")').count(), 1);
await page.selectOption("#examples", "biella"); await page.waitForTimeout(200); assert.equal(await page.locator(".m-pose").count(), 0);
assert.deepEqual(errors, []);
await browser.close();
console.log("posizioni: ok");
