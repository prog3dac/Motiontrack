// Prova delle parti da DXF nell'Editor. Uso come editor.mjs
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";

const { chromium } = createRequire(import.meta.url)("playwright");
const url = process.argv[2] || "http://127.0.0.1:4174/", shots = process.env.SHOTS;
const file = fileURLToPath(new URL("./dati/biella.dxf", import.meta.url));
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1440, height: 860 }, acceptDownloads: true })).newPage();
page.setDefaultTimeout(6000);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
const shot = async (n) => { if (shots) await page.screenshot({ path: `${shots}/${n}.png` }); };
const doc = () => page.evaluate(() => JSON.parse(localStorage.getItem("motiontrack.draft")).doc);
const px = (sel, x, y) => page.evaluate(([s, x, y]) => { const m = document.querySelector(s).getScreenCTM(); return [m.a * x + m.e, m.d * -y + m.f]; }, [sel, x, y]);
const click = async (x, y) => page.mouse.click(...await px(".el-canvas g", x, y));
const sheet = (x, y) => px("#viewport", x, y);
const tool = (id) => page.click(`[data-eltool="${id}"]`);
const side = (t) => page.locator(".el-side button", { hasText: t }).first().click();
const state = () => page.textContent("#el-state"), said = () => page.textContent(".el-toast");
const fine = () => page.click("#el-actions >> text=Fine");
/** importa solo il bordo e i fori: senza assi, vite, spline ed ellisse */
const load = async (press) => {
  const c = page.waitForEvent("filechooser"); await press(); await (await c).setFiles(file); await page.waitForSelector("dialog.dxf");
  await page.locator("dialog.dxf .dxf-layers label", { hasText: "ASSI" }).click();
  await page.click("dialog.dxf footer .primary");
};

await page.goto(url);
await page.waitForFunction(() => document.body.dataset.ready === "1");
await page.click("#file-menu summary"); await page.click('#file-menu [data-act="new"]');

// --- parte nuova: due fori danno il riferimento ---
await load(() => page.click("#palette >> text=Parte da DXF"));
assert.match(await page.textContent("#el-title"), /Parte nuova da DXF/);
assert.match(await state(), /due fori/);
await fine();
assert.match(await said(), /almeno due fori/);
await tool("line"); assert.match(await said(), /Metti prima due fori/);
await tool("hole");
await click(160.5, 0.7);
assert.match(await state(), /secondo foro/);
// ora l'origine è nel foro di destra: l'altro è a -160
await click(-159.4, 0.6);
assert.match(await state(), /Forma fissata dal contorno/);
await shot("parti-editor");
// spline ed ellisse non servono: si tolgono
await tool("select");
for (const [x, y] of [[-120, 40], [-110, -50]]) { await click(x, y); await page.keyboard.press("Delete"); }
assert.match(await page.textContent(".el-side"), /8 geometrie\. Sono il contorno/);
// asola a mano
await tool("slot"); await click(-120, 0); await click(-100, 0);
await fine();
assert.ok(!(await page.isVisible("#element")));

let d = await doc();
assert.equal(d.links.length, 1); assert.equal(d.slots.length, 1);
assert.equal(d.links[0].sketch.refs.length, 8); assert.equal(d.links[0].sketch.turn, 180);
assert.deepEqual(d.points.slice(0, 2).map((p) => [p.x, p.y]), [[0, 0], [-160, 0]]);
assert.equal(await page.locator("#viewport .m-part").count(), 1);
await shot("parti-foglio");

// --- rigida sul foglio: trascinando un foro gira, non si allunga; la misura si legge soltanto ---
assert.match(await page.textContent("#properties, #side"), /contorno di una parte/);
const len = (d) => Math.hypot(d.points[0].x - d.points[1].x, d.points[0].y - d.points[1].y);
await page.keyboard.press("Escape");
const a = await sheet(-160, 0), b = await sheet(-150, 90);
await page.mouse.move(...a); await page.mouse.down(); await page.mouse.move((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, { steps: 5 }); await page.mouse.move(...b, { steps: 5 }); await page.mouse.up();
d = await doc();
assert.ok(Math.abs(len(d) - 160) < 1e-4, `lunghezza ${len(d)}`);
assert.ok(Math.abs(d.points[1].y - d.points[0].y) > 20, "è girata");
await page.keyboard.press("Control+z");

// --- si sceglie anche facendo clic nel pieno, lontano dall'asta ---
await page.mouse.click(...await sheet(40, 60));
await page.mouse.click(...await sheet(-40, 11.5));
assert.match(await page.textContent("#side"), /contorno di una parte/);

// --- contorno su un'asta che c'è già, più corta di quanto dice il disegno ---
await page.click("#file-menu summary"); await page.click('#file-menu [data-act="new"]');
await page.locator('[data-tool="link"]').first().click();
await page.mouse.move(...await sheet(0, 0)); await page.mouse.down(); await page.mouse.move(...await sheet(50, 50), { steps: 4 }); await page.mouse.move(...await sheet(90, 120), { steps: 4 }); await page.mouse.up();
await page.keyboard.press("Escape");
await page.mouse.dblclick(...await sheet(45, 60));
await page.waitForSelector("#element:not([hidden])");
await load(() => page.click("#element .el-load"));
await side("Allinea");
await click(160, 0); await click(0, 0); await click(0.4, 0.4); await click(150, 0);
assert.match(await said(), /disegno misura 160 mm e qui ce ne sono 150/);
await fine();
d = await doc();
const refs = d.links[0].sketch.refs, hole = refs.filter((r) => r.a && r.a[2] === 8).map((r) => r.a.slice(0, 2));
assert.deepEqual(hole.sort((p, q) => p[0] - q[0]), [[0, 0], [160, 0]], "fori allineati alla base dell'asta");
assert.ok(Math.abs(len(d) - 150) < 1e-6);
await shot("parti-asta");

// --- Mostra: si torna alla vista schematica; il DXF porta il contorno; dopo la ricarica c'è ancora ---
await page.evaluate(() => { document.querySelector("#view-filter-body").closest("details").open = true; });
await page.locator("#view-filter-body label", { hasText: "Contorni delle parti" }).click();
assert.equal(await page.locator("#viewport .m-part").count(), 0);
await page.locator("#view-filter-body label", { hasText: "Contorni delle parti" }).click();
await page.reload(); await page.waitForFunction(() => document.body.dataset.ready === "1");
assert.equal(await page.locator("#viewport .m-part").count(), 1);
const down = page.waitForEvent("download");
await page.click("#file-menu summary"); await page.click('#file-menu [data-act="export-dxf"]');
const text = await (await import("node:fs/promises")).readFile(await (await down).path(), "utf8");
assert.ok(text.includes("CONTORNI"));

// --- tolto il contorno, l'asta torna libera ---
await page.mouse.dblclick(...await sheet(45, 60));
await page.waitForSelector("#element:not([hidden])");
await side("Scegli tutte"); await page.keyboard.press("Delete"); await fine();
assert.equal(await page.locator("#viewport .m-part").count(), 0);
assert.match(await page.textContent("#side"), /Senza quote né vincoli/);

assert.deepEqual(errors, []);
await browser.close();
console.log("Parti da DXF: ok");
