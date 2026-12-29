// Prova dello strumento Taglia nell'Editor e nello scheletro. Uso come editor.mjs
import { createRequire } from "node:module";
import assert from "node:assert/strict";

const { chromium } = createRequire(import.meta.url)("playwright");
const url = process.argv[2] || "http://127.0.0.1:4174/", shots = process.env.SHOTS;
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1440, height: 860 }, deviceScaleFactor: shots ? 2 : 1 })).newPage();
page.setDefaultTimeout(6000);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
const shot = async (n) => { if (shots) await page.screenshot({ path: `${shots}/${n}.png` }); };
const doc = () => page.evaluate(() => JSON.parse(localStorage.getItem("motiontrack.draft")).doc);
const px = (sel, x, y) => page.evaluate(([s, x, y]) => { const m = document.querySelector(s).getScreenCTM(); return [m.a * x + m.e, m.d * -y + m.f]; }, [sel, x, y]);
const sheet = (x, y) => px("#viewport", x, y), at = (x, y) => px(".el-canvas .el-refs + g", x, y);
const click = async (x, y) => page.mouse.click(...await at(x, y));
const tool = (id) => page.click(`[data-eltool="${id}"]`);
const said = () => page.textContent(".el-toast"), red = () => page.locator(".el-canvas .e-cut").count();

await page.goto(url);
await page.waitForFunction(() => document.body.dataset.ready === "1");
await page.click("#file-menu summary"); await page.click('#file-menu [data-act="new"]');
await page.locator('[data-tool="link"]').first().click();
await page.mouse.move(...await sheet(0, 0)); await page.mouse.down(); await page.mouse.move(...await sheet(40, 0), { steps: 4 }); await page.mouse.move(...await sheet(100, 0), { steps: 4 }); await page.mouse.up();
await page.keyboard.press("Escape");
await page.mouse.dblclick(...await sheet(50, 0));
await page.waitForSelector("#element:not([hidden])");

// --- un rettangolo e un cerchio sovrapposti diventano un contorno solo ---
await tool("rect"); await click(-10, -10); await click(80, 10);
await page.keyboard.press("Escape");
await tool("circle"); await click(100, 0); await click(100, 30);
await page.keyboard.press("Escape");
await page.keyboard.press("x");
assert.equal(await page.locator('[data-eltool="trim"].on').count(), 1, "tasto X");
await page.mouse.move(...await at(76, 10));
assert.equal(await red(), 1, "il tratto da togliere si vede prima");
await shot("taglia-prima");
await page.mouse.move(...await at(40, 25)); assert.equal(await red(), 0);
// il lato destro del rettangolo ha un estremo dentro il cerchio: si toglie con Elimina
await click(76, 10); await click(76, -10); await click(70, 0);
await click(80, 5);
assert.match(await said(), /usa Elimina/);
await page.keyboard.press("Escape"); await click(80, 5); await page.keyboard.press("Delete");
await page.locator(".el-zoom button").last().click();
const lo = await at(-18, 38), hi = await at(138, -38);
await page.mouse.move(...lo); await page.mouse.down(); await page.mouse.move(...hi, { steps: 6 }); await page.mouse.up();
await page.locator(".el-side label", { hasText: "Fa parte del contorno" }).click();
assert.match(await page.textContent(".el-side"), /4 geometrie\. Il contorno è chiuso/);
await shot("taglia-dopo");
await page.click("#el-actions >> text=Fine");
let d = await doc();
assert.equal(d.links[0].sketch.arcs.length, 1); assert.equal(d.links[0].sketch.circles.length, 0); assert.equal(d.links[0].sketch.lines.length, 3);

// --- nello scheletro: avviso sulle quote che cadono, e un solo Annulla ---
await page.keyboard.press("Escape"); await page.keyboard.press("k");
await page.waitForSelector("#element:not([hidden])");
await tool("line"); await click(0, 50); await click(100, 50); await page.locator(".el-zoom button").first().click(); await page.locator(".el-zoom button").first().click(); await tool("line"); await click(60, 20); await click(60, 80);
await tool("dim"); await click(30, 50); await click(30, 50); await page.keyboard.press("Enter");
await page.keyboard.press("Escape"); await tool("trim");
await page.mouse.move(...await at(85, 50));
assert.match(await page.textContent(".el-canvas"), /Toglie anche 1 quota o vincolo/);
await click(85, 50);
assert.match(await said(), /è andato via: Lunghezza linea 1/);
await page.keyboard.press("Control+z");
assert.match(await page.textContent(".el-side"), /Lunghezza linea 1/);
await page.click("#el-actions >> text=Fine");
d = await doc(); assert.equal(d.skeleton.lines.length, 2);

assert.deepEqual(errors, []);
await browser.close();
console.log("Taglia: ok");
