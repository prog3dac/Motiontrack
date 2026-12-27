// Cilindri, carichi, ricerca da traiettoria, varianti, sfondo e DXF nel browser.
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
const status = () => page.textContent("#status");
const props = () => page.textContent("#properties");
const draft = () => page.evaluate(() => JSON.parse(localStorage.getItem("motiontrack.draft")).doc);
const at = async (x, y) => { const b = await page.locator("#canvas").boundingBox(); return [b.x + x, b.y + y]; };
const drag = async (...p) => { await page.mouse.move(...p[0]); await page.mouse.down(); for (const q of p.slice(1)) await page.mouse.move(...q, { steps: 3 }); await page.mouse.up(); };
const pins = () => page.$$eval(".m-pin", (l) => l.map((c) => { const r = c.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }));
const menu = async (act) => { await page.click("#file-menu summary"); await page.click(`#file-menu [data-act="${act}"]`); };
const saved = async (act) => { const [d] = await Promise.all([page.waitForEvent("download"), act()]); return readFileSync(await d.path(), "utf8"); };
const set = async (label, v) => { const i = page.getByLabel(label, { exact: true }); await i.fill(String(v)); await i.press("Enter"); };

await page.goto(url);
await page.waitForFunction(() => document.body.dataset.ready === "1");

// --- leva con cilindro disegnata a mano ---
await menu("new");
const A = await at(300, 300), B = await at(500, 300), D = await at(400, 480);
await page.keyboard.press("a"); await drag(A, B);
await page.keyboard.press("c"); await drag(D, B);
await page.keyboard.press("t"); await page.mouse.click(...A); await page.mouse.click(...D);
await page.keyboard.press("p"); await page.mouse.click(...B);
await page.keyboard.press("Escape");
assert.match(await status(), /1 GDL/);
await page.mouse.click((B[0] + D[0]) / 2, (B[1] + D[1]) / 2);
assert.match(await props(), /Cilindro C–B/);
await set("Corsa", 35); await set("Andata", "0,8");
await page.getByLabel("Legge di moto").selectOption("trapezoid");
let d = await draft();
assert.deepEqual([d.cylinders[0].stroke, d.cylinders[0].program.out, d.cylinders[0].program.profile], [35, 0.8, "trapezoid"]);
await page.mouse.click(...B);
await set("Forza Y", -200);
assert.equal(await page.locator(".m-force").count(), 1);
await shot("v2-cilindro");
await page.click("#btn-sim");
assert.match(await props(), /Cilindro C1Corsa35,0 mm/);
assert.match(await props(), /Spinta massima[\d,]+ N a /);
for (const q of ["stroke", "thrust", "power", "reaction"]) { await page.selectOption("#graph-q", q); assert.ok(await page.locator(".g-line").count() >= 1, q); }
await page.selectOption("#graph-q", "torque");
assert.match(await page.textContent("#graph-legend"), /non ha motori/);
await page.click("#btn-draw");
// corsa impossibile: si blocca e lo dice
await page.mouse.click((B[0] + D[0]) / 2, (B[1] + D[1]) / 2 + 2);
await page.keyboard.press("Escape");
await page.getByLabel("Corsa C1").fill("500"); await page.getByLabel("Corsa C1").press("Enter");
await page.click("#btn-sim");
assert.match(await page.textContent("#hint"), /si blocca dopo/);
await page.click("#btn-draw");
await page.keyboard.press("Control+z");

// --- motore alternato ---
await page.selectOption("#examples", "quadrilatero");
await page.getByLabel("Moto", { exact: true }).selectOption("swing");
await set("Corsa", 80);
assert.match(await status(), /1 GDL/);
assert.equal((await draft()).motors[0].swing.angle, 80);

// --- varianti ---
await page.selectOption("#examples", "biella");
await page.click('[data-rail="variants"]');
await page.click("text=Salva come variante");
await set("Asta A–B", 30);
await page.click("text=Confronta");
assert.equal(await page.locator(".m-trace[stroke-dasharray]").count(), 1);
await page.click("#btn-sim");
assert.match(await props(), /Corsa C \[mm\]60,0080,00/);
assert.match(await props(), /Angolo di trasmissioneMinimo75,5° a/);
await page.selectOption("#graph-q", "a");
assert.equal(await page.locator(".g-ref").count(), 1);
await shot("v2-varianti");
await page.click("#btn-draw");
await page.click(".variant >> text=Apri");
d = await draft();
assert.ok(Math.abs(Math.hypot(d.points[1].x, d.points[1].y) - 40) < 1e-6 && d.variants.length === 1);

// --- ricerca da traiettoria ---
await menu("new");
await page.click('[data-rail="synth"]');
await page.click("text=Disegna la traiettoria");
const c0 = await at(420, 300), loop = [];
for (let i = 0; i <= 40; i++) { const t = (i / 40) * 2 * Math.PI; loop.push([c0[0] + 130 * Math.cos(t), c0[1] + 60 * Math.sin(t) + 25 * Math.cos(2 * t)]); }
await drag(...loop);
assert.equal(await page.getByLabel("Traiettoria chiusa").isChecked(), true);
await page.click("text=Cerca meccanismi");
await page.waitForSelector("#palette .palette-item", { timeout: 60000 });
await page.click("#palette .palette-item >> nth=0");
assert.match(await status(), /1 GDL/);
await shot("v2-ricerca");
const n1 = (await draft()).points.length;
await page.click("#palette .palette-item >> nth=1");
assert.ok(Math.abs((await draft()).points.length - n1) <= 1, "il secondo risultato sostituisce il primo");
assert.match(await status(), /1 GDL/);
// a punti, con clic
await menu("new");
await page.click('[data-rail="synth"]');
await page.click("text=Disegna la traiettoria");
for (const p of [[250, 300], [350, 250], [450, 240], [550, 260]]) await page.mouse.click(...(await at(...p)));
assert.equal(await page.locator(".m-vertex").count(), 4);
await page.keyboard.press("Escape");
await page.click("text=Cerca meccanismi");
await page.click("text=Interrompi");
assert.equal(await page.locator("#palette progress").count(), 0);

// --- sfondo ---
await page.selectOption("#examples", "biella");
await page.click('[data-rail="image"]');
const png = await page.evaluate(() => { const c = document.createElement("canvas"); c.width = 400; c.height = 200; const g = c.getContext("2d"); g.fillStyle = "#f5c518"; g.fillRect(0, 0, 400, 200); g.fillStyle = "#333"; g.fillRect(100, 100, 200, 4); return c.toDataURL().split(",")[1]; });
await page.setInputFiles("#image-input", { name: "foto.png", mimeType: "image/png", buffer: Buffer.from(png, "base64") });
await page.waitForSelector("#background image");
const w0 = (await draft()).background.width;
await page.click("text=Imposta la scala…");
const box = await page.locator("#background image").boundingBox();
await page.mouse.click(box.x + box.width / 4, box.y + box.height / 2); await page.mouse.click(box.x + (box.width * 3) / 4, box.y + box.height / 2);
await set("Distanza reale", 100);
d = await draft();
assert.ok(Math.abs(d.background.width - 200) < 1.5, `scala: ${w0} → ${d.background.width}`);
assert.ok(d.background.image.startsWith("data:image/jpeg"));
await page.click("text=Sposta trascinando");
const y0 = d.background.y;
await drag(await at(300, 300), await at(300, 350));
assert.ok((await draft()).background.y < y0);
await page.keyboard.press("Escape");
await shot("v2-sfondo");
await page.reload();
await page.waitForFunction(() => document.body.dataset.ready === "1");
assert.equal(await page.locator("#background image").count(), 1, "lo sfondo resta dopo la ricarica");
assert.match(await saved(() => menu("export-svg")), /<image href="data:image\/jpeg/);
assert.match(await saved(() => menu("export")), /"image": "data:image/);
const dxf = await saved(() => menu("export-dxf"));
assert.ok(dxf.startsWith("0\nSECTION") && dxf.trimEnd().endsWith("EOF") && dxf.includes("TRAIETTORIE"));
await page.click('[data-rail="image"]'); await page.click("text=Togli immagine");
assert.equal(await page.locator("#background image").count(), 0);

// --- esempi nuovi e CSV con le forze ---
for (const id of ["sollevatore", "ginocchiera", "sequenza"]) {
  await page.selectOption("#examples", id);
  await page.click("#btn-sim");
  await page.selectOption("#graph-q", id === "ginocchiera" ? "thrust" : "stroke");
  await page.waitForTimeout(900);
  assert.equal(await page.isVisible("#hint"), false, id);
  await shot(`v2-${id}`);
  if (id === "ginocchiera") assert.match((await saved(() => page.click('#sim-bar [data-act="export-csv"]'))).split("\r\n")[0], /Cilindro C1 forza \[N\]/);
  await page.click("#btn-draw");
}
assert.deepEqual(errors, []);
await browser.close();
console.log("funzioni: ok");
