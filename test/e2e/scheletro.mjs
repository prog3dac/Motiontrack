// Prova dello scheletro di riferimento. Uso come editor.mjs
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const { chromium } = createRequire(import.meta.url)("playwright");
const url = process.argv[2] || "http://127.0.0.1:4174/", shots = process.env.SHOTS;
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1440, height: 860 }, acceptDownloads: true })).newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
const shot = async (n) => { if (shots) await page.screenshot({ path: `${shots}/${n}.png` }); };
const draft = () => page.evaluate(() => JSON.parse(localStorage.getItem("motiontrack.draft")).doc);
const close = (a, b, msg, e = 1e-5) => assert.ok(Math.abs(a - b) < e, `${msg}: ${a} invece di ${b}`);
const px = (sel, x, y) => page.evaluate(([s, x, y]) => { const m = document.querySelector(s).getScreenCTM(); return [m.a * x + m.e, m.d * -y + m.f]; }, [sel, x, y]);
const el = (x, y) => px(".el-canvas g", x, y), sheet = (x, y) => px("#viewport", x, y);
const tool = (id) => page.click(`[data-eltool="${id}"]`);
const click = async (x, y) => page.mouse.click(...await el(x, y));
const pick = async (...list) => { for (const [i, p] of list.entries()) { if (i) await page.keyboard.down("Shift"); await click(...p); if (i) await page.keyboard.up("Shift"); } };
const value = async (v) => { const i = page.getByLabel("Valore della quota"); if (!(await i.isVisible())) { await shot("sk-errore"); assert.fail(`nessuna casella per ${v}: ${await page.textContent(".el-toast")}`); } await i.fill(v); await i.press("Enter"); };
const rule = (name) => page.locator(".el-rules button", { hasText: name }).click({ timeout: 2000 });
const state = () => page.textContent("#el-state");
const drag = async (a, b) => { await page.mouse.move(...a); await page.mouse.down(); await page.mouse.move((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, { steps: 4 }); await page.mouse.move(...b, { steps: 4 }); await page.mouse.up(); };

const n = async () => page.evaluate(() => [...document.querySelectorAll(".el-canvas rect.e-node")].map((c) => { const w = Number(c.getAttribute("width")) / 2; return [Number(c.getAttribute("x")) + w, -Number(c.getAttribute("y")) - w]; }));

await page.goto(url);
await page.waitForFunction(() => document.body.dataset.ready === "1");
await page.click("#file-menu summary"); await page.click('#file-menu [data-act="new"]');

// --- foglio vuoto: si entra, si disegna, si quota ---
await page.click('[data-rail="skeleton"]');
await page.click("#palette >> text=Disegna scheletro");
assert.equal(await page.textContent("#el-title"), "Scheletro di riferimento");
assert.equal(await state(), "Vuoto");
assert.equal(await page.locator('[data-eltool="hole"], [data-eltool="slot"]').count(), 0, "fori e asole solo negli elementi");
// circonferenza centrata nell'origine, agganciata agli assi, quotata come diametro
await tool("circle");
await click(0, 0); await click(22, 20);
assert.match(await state(), /Manca 1 quota/);
await tool("dim");
const r0 = await page.evaluate(() => Number(document.querySelector(".el-canvas circle.e-line").getAttribute("r")));
await click(-r0, 0.01); await page.mouse.click(...await el(-60, 45));
await value("60");
assert.match(await state(), /Definito del tutto/);
assert.match(await page.textContent('.el-canvas [data-dim] text'), /Ø 60/);
// rettangolo, con quote dagli assi
await tool("rect");
await click(50, 20); await click(90, 45);
await tool("dim");
await click(70, 20); await page.mouse.click(...await el(70, 8)); await value("50");
const [c4] = (await n()).slice(-1);
await click(c4[0], c4[1] - 10); await page.mouse.click(...await el(c4[0] - 8, 30)); await value("24");
assert.match(await state(), /Mancano 2 quote/);
await tool("select");
await pick((await n())[1]);
await rule("Fisso");
assert.match(await state(), /Definito del tutto/);
// asse, arco, simmetria, poligono, polilinea e punto
await tool("axis");
await click(0, -60); await click(0, 80);
await shot("sk-ambiente-1");
await tool("arc");
await click(-90, -40); await click(-50, -40); await click(-70, -28);
await tool("polygon");
await page.getByLabel("Lati del poligono").fill("5"); await page.keyboard.press("Tab");
await click(70, -40); await click(90, -40);
await tool("poly");
await click(-90, 50); await click(-60, 70); await click(-40, 50); await click(-90, 50);
await tool("point");
await click(30, 60);
await tool("select");
const before = await n();
await pick(before.at(-1), before.at(-2));
await shot("sk-ambiente-2");
await page.keyboard.press("Escape");
// simmetria: il punto isolato e il vertice della polilinea rispetto all'asse
await pick([-60, 70], [30, 60], [0, 55]);
await shot("sk-scelti");
await rule("Simmetrici");
const after = await n(), P = after.at(-1);
assert.ok(after.some(([x, y]) => Math.abs(x + P[0]) < 1e-3 && Math.abs(y - P[1]) < 1e-3), `simmetrico di ${P}`);
// un vincolo di troppo è rifiutato
await pick([-60, 70].map((v, i) => after.find(([x, y]) => Math.abs(x + P[0]) < 1e-3 && Math.abs(y - P[1]) < 1e-3)[i]), P, [0, 55]);
await rule("Simmetrici");
assert.match(await page.textContent(".el-toast"), /già rispettato/);
await page.keyboard.press("Control+z"); await page.keyboard.press("Control+y");
await shot("sk-ambiente-3");
await page.click("#el-actions >> text=Fine, torna al foglio");
assert.equal(await page.isVisible("#element"), false);
let d = await draft();
const k = d.skeleton;
assert.deepEqual([k.lines.length, k.circles.length, k.arcs.length, k.nodes.filter((x) => x.mark).length], [4 + 1 + 5 + 3, 2, 1, 1]);
close(k.circles[0].r, 30, "raggio");
await shot("sk-foglio");

// --- fuori: non si seleziona, non si sposta, non si elimina ---
const same = JSON.stringify(k);
await page.keyboard.press("Escape");
await drag(await sheet(30, 0), await sheet(60, -30));
await page.keyboard.press("Control+a"); await page.keyboard.press("Delete");
assert.equal(JSON.stringify((await draft()).skeleton), same, "sul foglio lo scheletro non cambia");

// --- gli elementi si agganciano: manovella dal centro al cerchio, biella fino all'angolo del rettangolo ---
const corner = k.nodes.find((x) => k.lines[0].a === x.id), rim = [30 * Math.cos(1), 30 * Math.sin(1)];
await page.keyboard.press("a");
const c0 = await sheet(0, 0), c1 = await sheet(...rim);
await page.mouse.move(c0[0] + 5, c0[1] + 4);
assert.equal(await page.locator(".m-snap").count(), 1, "l'aggancio si vede prima del clic");
await drag([c0[0] + 5, c0[1] + 4], [c1[0] + 2, c1[1] - 2]);
const c2 = await sheet(corner.x, corner.y);
await drag(c1, [c2[0] + 4, c2[1] - 5]);
d = await draft();
const [A, B, C] = d.points;
close(A.x, 0, "centro X"); close(A.y, 0, "centro Y"); close(Math.hypot(B.x, B.y), 30, "sulla circonferenza"); close(C.x, corner.x, "angolo X"); close(C.y, corner.y, "angolo Y");
// corsoio sulla linea: ne prende la direzione
await page.keyboard.press("g"); await page.mouse.click(...await sheet(C.x, C.y));
await page.keyboard.press("t"); await page.mouse.click(...await sheet(0, 0));
await page.keyboard.press("m"); await page.mouse.click(...await sheet(0, 0));
await page.keyboard.press("Escape");
d = await draft();
assert.ok([0, 90].includes(Math.round(Math.abs(d.guides[0].on.angle) * 1e6) / 1e6), "guida lungo il lato");
assert.match(await page.textContent("#status"), /1 GDL/);
await shot("sk-meccanismo");
// trascinando, il punto torna sullo scheletro; con Alt no
const b0 = await sheet(B.x, B.y), b1 = await sheet(30 * Math.cos(2), 30 * Math.sin(2));
await drag(b0, [b1[0] - 3, b1[1] - 2]);
let q = (await draft()).points[1];
close(Math.hypot(q.x, q.y), 30, "trascinato sulla circonferenza");
await page.keyboard.press("Control+z");
await page.click("#btn-sim"); await page.waitForTimeout(200); await shot("sk-simula"); await page.click("#btn-draw");

// --- rientro: Annulla scarta, il meccanismo resta com'era ---
const pts = JSON.stringify((await draft()).points);
await page.keyboard.press("Escape"); await page.keyboard.press("k");
await tool("line"); await click(-40, -10); await click(-20, -20);
const cancel = page.locator("#el-actions button", { hasText: "Annulla" });
await cancel.click(); await page.locator("#el-actions button", { hasText: "Scarto" }).click();
assert.equal(JSON.stringify((await draft()).skeleton), same); assert.equal(JSON.stringify((await draft()).points), pts);
// una quota cambiata: lo scheletro si muove, il meccanismo resta dov'è
await page.keyboard.press("k");
await page.getByLabel("Diametro cerchio 1", { exact: true }).fill("80"); await page.keyboard.press("Enter");
await page.click("#el-actions >> text=Fine, torna al foglio");
close((await draft()).skeleton.circles[0].r, 40, "diametro nuovo"); assert.equal(JSON.stringify((await draft()).points), pts);
await page.click("#stage", { position: { x: 5, y: 400 } });
await page.keyboard.press("Control+z");
assert.equal(JSON.stringify((await draft()).skeleton), same, "Ctrl+Z annulla tutta la modifica dello scheletro");

// --- si nasconde, resta nel progetto e nei file ---
await page.click('[data-rail="skeleton"]');
await page.locator("#palette").getByLabel("Mostra sul foglio").uncheck();
assert.equal(await page.locator(".m-skel").count(), 0);
await page.reload(); await page.waitForFunction(() => document.body.dataset.ready === "1");
assert.equal(await page.locator(".m-skel").count(), 0, "la scelta resta alla riapertura");
// dal menu Mostra: si vede e va in primo piano, sopra gli elementi e sotto le traiettorie
const menu = page.locator("#view-filter-body"), front = menu.getByLabel("Scheletro in primo piano"), seen = menu.getByLabel("Scheletro di riferimento"), order = () => page.evaluate(() => { const all = [...document.querySelectorAll("#viewport *")], at = (q) => all.indexOf(document.querySelector(q)); return [at(".m-link"), at(".m-skel"), at("#viewport > .m-trace")]; });
await page.click("#view-filter summary"); await seen.check();
let [el1, sk, tr] = await order();
assert.ok(sk >= 0 && sk < el1, "di norma sta dietro");
await seen.uncheck(); await front.check();
assert.ok(await menu.isVisible(), "il menu resta aperto");
[el1, sk, tr] = await order();
assert.ok(sk > el1, "davanti agli elementi, e di nuovo visibile"); assert.ok(tr < 0 || tr > sk, "sotto le traiettorie");
await shot("sk-davanti");
assert.equal((await draft()).skeletonFront, true);
await page.click('[data-rail="skeleton"]'); // la palette riparte da Disegna
await page.locator("#palette").getByLabel("In primo piano").uncheck();
assert.equal((await draft()).skeletonFront, undefined);
await page.reload(); await page.waitForFunction(() => document.body.dataset.ready === "1");
assert.deepEqual((await draft()).skeleton, k); assert.ok(await page.locator(".m-skel").count() > 10);
const save = async (act) => { const [f] = await Promise.all([page.waitForEvent("download"), (async () => { await page.click("#file-menu summary"); await page.click(`#file-menu [data-act="${act}"]`); })()]); return readFileSync(await f.path(), "utf8"); };
assert.deepEqual(JSON.parse(await save("export")).skeleton, k);
assert.match(await save("export-dxf"), /CIRCLE\n8\nSCHELETRO/); assert.match(await save("export-svg"), /class="m-skel/);
// un meccanismo pronto si aggiunge senza perderlo; si elimina solo con il suo comando
await page.click('[data-rail="ready"]'); await page.locator("#palette .palette-item").first().click();
assert.deepEqual((await draft()).skeleton, k);
await page.click('[data-rail="skeleton"]'); await page.click("#palette >> text=Elimina scheletro");
assert.equal((await draft()).skeleton, undefined);

assert.deepEqual(errors, []);
await browser.close();
console.log("scheletro: ok");
