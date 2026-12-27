// Camme nel browser: strumento, pannello con la legge, simulazione, esportazioni.
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const { chromium } = createRequire(import.meta.url)("playwright");
const url = process.argv[2] || "http://127.0.0.1:4174/", shots = process.env.SHOTS;
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1440, height: 860 }, acceptDownloads: true })).newPage();
page.setDefaultTimeout(8000);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
const shot = async (n) => { if (shots) await page.screenshot({ path: `${shots}/${n}.png` }); };
const status = () => page.textContent("#status"), props = () => page.textContent("#properties");
const draft = () => page.evaluate(() => JSON.parse(localStorage.getItem("motiontrack.draft")).doc);
const at = async (x, y) => { const b = await page.locator("#canvas").boundingBox(); return [b.x + x, b.y + y]; };
const drag = async (...p) => { await page.mouse.move(...p[0]); await page.mouse.down(); for (const q of p.slice(1)) await page.mouse.move(...q, { steps: 3 }); await page.mouse.up(); };
const menu = async (act) => { await page.click("#file-menu summary"); await page.click(`#file-menu [data-act="${act}"]`); };
const saved = async (act) => { const [d] = await Promise.all([page.waitForEvent("download"), act()]); return readFileSync(await d.path(), "utf8"); };
const set = async (label, v) => { const i = page.getByLabel(label, { exact: true }); await i.fill(String(v)); await i.press("Enter"); };
const near = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) < tol, `${a} invece di ${b}`);
const pitch = (d) => { const c = d.cams[0], [o, q] = [c.pivot, c.point].map((id) => d.points.find((p) => p.id === id)); return Math.hypot(o.x - q.x, o.y - q.y); };

await page.goto(url);
await page.waitForFunction(() => document.body.dataset.ready === "1");

// --- punteria disegnata nel vuoto ---
await menu("new");
await page.keyboard.press("e");
await drag(await at(400, 500), await at(400, 380));
assert.match(await status(), /1 GDL/);
let d = await draft();
assert.deepEqual([d.cams.length, d.motors.length, d.guides.length, d.links.length], [1, 1, 2, 2]);
assert.match(await props(), /Camma K1.*Punteria in/);
await shot("camma-disegno");

// --- misure e legge ---
await set("Raggio base", 45);
d = await draft();
near(pitch(d), 45 + d.cams[0].roller);
await set("Raggio rullo", 8);
near(pitch(await draft()), 53);
await set("Gradi del tratto 1", 90);
await set("Alzata a fine tratto 1", 15); await set("Alzata a fine tratto 2", 15);
await page.getByLabel("Legge del tratto 1").selectOption("poly5");
d = await draft();
assert.deepEqual(d.cams[0].law.map((s) => [s.deg, s.to]), [[90, 15], [90, 15], [120, 0], [60, 0]]);
assert.equal(d.cams[0].law[0].profile, "poly5");
await set("Gradi del tratto 1", 200);
assert.deepEqual((await draft()).cams[0].law.map((s) => s.deg), [90, 90, 120, 60], "i gradi non possono superare il tratto successivo");
await page.click("text=Aggiungi tratto");
assert.equal((await draft()).cams[0].law.length, 5);
await page.keyboard.press("Control+z");
// partire a metà sosta alta solleva il rullo ma non cambia il raggio base
await set("Angolo di partenza della camma", 120);
d = await draft();
near(d.cams[0].phase, 120); near(pitch(d), 68, 1e-5);
assert.equal(await page.getByLabel("Raggio base", { exact: true }).inputValue(), "45");
await set("Angolo di partenza della camma", 0);
near(pitch(await draft()), 53, 1e-5);
// trascinando la camma si sposta tutto insieme
const disc = await page.locator(".m-disc").boundingBox();
await drag([disc.x + disc.width * 0.25, disc.y + disc.height * 0.6], [disc.x + disc.width * 0.25 + 90, disc.y + disc.height * 0.6 + 40]);
near(pitch(await draft()), 53, 1e-5);
assert.match(await status(), /1 GDL/);

// --- simulazione ---
await page.click("#btn-sim");
assert.match(await props(), /Camma K1Corsa del rullo15,00 mm/);
for (const q of ["lift", "press"]) { await page.selectOption("#graph-q", q); assert.equal(await page.locator(".g-line").count(), 1, q); }
await page.selectOption("#graph-q", "contact");
assert.match(await page.textContent("#graph-legend"), /Aggiungi in Disegno un carico/);
assert.match((await saved(() => page.click('#sim-bar [data-act="export-csv"]'))).split("\r\n")[0], /camma K1 alzata \[mm\]/);
await page.click("#btn-draw");
const dxf = await saved(() => menu("export-dxf"));
assert.ok(dxf.includes("\nCAMME\n"));
assert.match(await saved(() => menu("export-svg")), /class="m-disc"/);

// --- bilanciere: asta incernierata, poi la camma sulla sua estremità ---
await menu("new");
const D = await at(620, 330), Q = await at(420, 330);
await page.keyboard.press("a"); await drag(Q, D);
await page.keyboard.press("t"); await page.mouse.click(...D);
await page.keyboard.press("e"); await drag(await at(400, 480), Q);
assert.match(await status(), /1 GDL/);
assert.match(await props(), /Bilanciere A–B/);
assert.match(await props(), /Alzata °/);
await shot("camma-bilanciere-disegno");
// un punto a telaio non può fare da rullo
await page.keyboard.press("e"); const o = await page.locator(".m-pin >> nth=2").boundingBox(); await drag([o.x + 150, o.y + 60], [o.x + o.width / 2, o.y + o.height / 2]);
assert.equal((await draft()).cams.length, 1);
await page.keyboard.press("Escape");

// --- esempi, sottotaglio ed eliminazione ---
for (const id of ["camma", "bilanciere-camma"]) {
  await page.selectOption("#examples", id);
  assert.match(await status(), /1 GDL/); assert.equal(await page.locator("#issues .warning").count(), 0, id);
  await page.click("#btn-sim"); await page.selectOption("#graph-q", "contact"); await page.waitForTimeout(350);
  assert.match(await props(), /Spinta minima[\d,]+ N/);
  await shot(id);
  await page.click("#btn-draw");
}
await page.selectOption("#examples", "camma");
const e = await page.locator(".m-disc").boundingBox();
await page.mouse.click(e.x + e.width * 0.25, e.y + e.height * 0.6);
await set("Raggio base", 10); await set("Gradi del tratto 1", 35);
assert.match(await props(), /sottotaglio/);
assert.match(await page.textContent("#issues"), /sottotaglio/);
await shot("camma-sottotaglio");
await page.click("text=Elimina camma");
d = await draft();
assert.deepEqual([d.cams.length, d.motors.length, d.links.length], [0, 0, 1]);
assert.deepEqual(errors, []);
await browser.close();
console.log("camme: ok");
