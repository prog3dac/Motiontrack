// Prova del contorno automatico e disegnato, e della massa che ne esce. Uso come editor.mjs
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
const sheet = (x, y) => px("#viewport", x, y);
const click = async (x, y, o) => page.mouse.click(...await px(".el-canvas g", x, y), o);
const tool = (id) => page.click(`[data-eltool="${id}"]`);
const put = async (label, v) => { const f = page.locator("#side").getByLabel(label, { exact: true }); await f.fill(String(v)); await f.press("Enter"); };
const parts = () => page.locator("#viewport .m-part").count(), side = () => page.textContent("#side");
const drag = async (a, b) => { const p = await sheet(...a), q = await sheet(...b); await page.mouse.move(...p); await page.mouse.down(); await page.mouse.move((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, { steps: 5 }); await page.mouse.move(...q, { steps: 5 }); await page.mouse.up(); };
/** nell'Editor, riquadro attorno a tutto */
const frame = async (L) => { const a = await px(".el-canvas g", -23.5, 40), b = await px(".el-canvas g", L + 23.5, -30); await page.mouse.move(...a); await page.mouse.down(); await page.mouse.move(...b, { steps: 6 }); await page.mouse.up(); };
const len = (d) => Math.hypot(d.points[0].x - d.points[1].x, d.points[0].y - d.points[1].y);

await page.goto(url);
await page.waitForFunction(() => document.body.dataset.ready === "1");
await page.click("#file-menu summary"); await page.click('#file-menu [data-act="new"]');
await page.locator('[data-tool="link"]').first().click();
await drag([0, 0], [90, 120]);
await page.keyboard.press("Escape");
await page.mouse.click(...await sheet(45, 60));

// --- automatico: larghezza, spessore e materiale; si allunga ancora ---
assert.equal(await parts(), 0);
await put("Larghezza", 30);
assert.equal(await parts(), 1);
await put("Spessore", 10);
let d = await doc();
const mass = (L, W, t, rho) => (L * W + Math.PI * W * W / 4) * t * rho * 1e-9;
const shown = async () => Number((await page.locator("#side .field.set", { hasText: "Massa" }).locator("output").textContent()).replace(",", "."));
assert.ok(Math.abs(await shown() - mass(len(d), 30, 10, 7850)) < 2e-3, "massa calcolata");
await page.locator("#side").getByLabel("Materiale", { exact: true }).selectOption({ label: "Alluminio" });
assert.equal((await doc()).links[0].density, 2700);
await put("Densità", 1000);
assert.equal(await page.locator("#side").getByLabel("Materiale", { exact: true }).locator("option:checked").textContent(), "Altro");
await shot("contorno-largo");
await page.keyboard.press("Escape");
await drag([d.points[1].x, d.points[1].y], [150, 120]);
const longer = await doc();
assert.ok(Math.abs(len(longer) - len(d)) > 10, "l'asta si allunga come prima");
assert.equal(await parts(), 1);

// --- disegnato: un rettangolo segnato come contorno, con un foro ---
const mid = [longer.points[1].x / 2, longer.points[1].y / 2];
await page.mouse.dblclick(...await sheet(...mid));
await page.waitForSelector("#element:not([hidden])");
assert.equal(await page.locator(".el-canvas .m-part").count(), 1, "nell'Editor si vede il contorno automatico");
const L = len(longer);
await tool("rect"); await click(-20, -25); await click(L + 20, 35);
await tool("circle"); await click(L / 2, 15); await click(L / 2 + 8, 15);
await tool("select");
assert.match(await page.textContent(".el-side"), /Per dare un contorno/);
await click(L / 4, -25); // una linea sola non chiude
await page.locator(".el-side label", { hasText: "Fa parte del contorno" }).click();
assert.match(await page.textContent(".el-side"), /non è ancora chiuso/);
await page.keyboard.press("Control+z");
await frame(L);
await page.locator(".el-side label", { hasText: "Fa parte del contorno" }).click();
assert.match(await page.textContent(".el-side"), /5 geometrie\. Il contorno è chiuso/);
await shot("contorno-editor");
await page.click("#el-actions >> text=Fine");
d = await doc();
assert.equal(d.links[0].sketch.lines.filter((x) => x.edge).length, 4); assert.equal(d.links[0].sketch.circles.filter((x) => x.edge).length, 1);
assert.match(await side(), /un contorno disegnato \(5 geometrie\)/);
assert.equal(await page.locator("#side").getByLabel("Larghezza", { exact: true }).count(), 0);
assert.ok(Math.abs(await shown() - ((L + 40) * 60 - Math.PI * 64) * 10 * 1000 * 1e-9) < 3e-3, `massa con il foro: ${await shown()}`);
await shot("contorno-foglio");
// ora è rigido
await page.keyboard.press("Escape");
await drag([d.points[1].x, d.points[1].y], [100, 160]);
assert.ok(Math.abs(len(await doc()) - L) < 1e-4, "con il contorno disegnato non si allunga");

// --- dopo la ricarica c'è ancora; tolto il segno torna quello automatico ---
await page.reload(); await page.waitForFunction(() => document.body.dataset.ready === "1");
assert.equal(await parts(), 1);
d = await doc();
await page.mouse.dblclick(...await sheet(d.points[1].x * 0.3, d.points[1].y * 0.3));
await page.waitForSelector("#element:not([hidden])");
await frame(L);
await page.locator(".el-side label", { hasText: "Fa parte del contorno" }).click();
await page.click("#el-actions >> text=Fine");
assert.match(await side(), /Vincolato in parte: manca 1 quota/);
assert.equal(await parts(), 1);
await put("Larghezza", 0);
assert.equal(await parts(), 0);
assert.equal(await page.locator("#side").getByLabel("Massa", { exact: true }).inputValue(), "0", "la massa torna quella scritta");

assert.deepEqual(errors, []);
await browser.close();
console.log("Contorno: ok");
