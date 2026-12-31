// Molla di torsione nel browser: strumento, dati e lucchetti, trascinamento, proposte, Simula, specchio, copia. Uso: come editor.mjs
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";

const { chromium } = createRequire(import.meta.url)("playwright");
const url = process.argv[2] || "http://127.0.0.1:4174/", shots = process.env.SHOTS;
const browser = await chromium.launch(), page = await (await browser.newContext({ viewport: { width: 1440, height: 860 } })).newPage();
page.setDefaultTimeout(5000);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
const shot = async (n) => { if (shots) await page.screenshot({ path: `${shots}/${n}.png` }); };
const doc = () => page.evaluate(() => JSON.parse(localStorage.getItem("motiontrack.draft")).doc);
const px = (x, y) => page.evaluate(([x, y]) => { const m = document.querySelector("#viewport").getScreenCTM(); return [m.a * x + m.e, m.d * -y + m.f]; }, [x, y]);
const drag = async (a, c) => { await page.mouse.move(...await px(...a)); await page.mouse.down(); await page.mouse.move(...await px((a[0] + c[0]) / 2, (a[1] + c[1]) / 2), { steps: 3 }); await page.mouse.move(...await px(...c), { steps: 4 }); await page.mouse.up(); };
const NAMES = { camma: "Prova: camma che perde il rullo", leva: "Prova: leva con un peso", ribalta: "Prova: ribalta con cilindro" };
// entrando in un modo la vista si adatta: per la molla serve posto attorno
const wide = async () => { for (let i = 0; i < 2; i++) await page.click('[data-act="zoom-out"]'); await page.waitForTimeout(150); };
const load = async (id) => { await page.setInputFiles("#file-input", fileURLToPath(new URL(`./dati/molla-${id}.motiontrack`, import.meta.url))); await page.waitForFunction((n) => localStorage.getItem("motiontrack.draft")?.includes(n), NAMES[id]); await wide(); };
const draw = async () => { await page.click("#btn-draw"); await wide(); };
const btn = (t) => page.click(`#properties button:has-text("${t}")`);
const type = (v) => page.selectOption('#properties select[aria-label="Tipo"], #properties label:has-text("Tipo") select', v);
const panel = () => page.innerText("#properties"), toast = () => page.innerText("#toast").catch(() => "");
await page.goto(url); await page.waitForFunction(() => document.body.dataset.ready === "1");
const near = (a, b, n, e = 0.01) => assert(Math.abs(a - b) < e, `${n}: ${a} ${b}`), T = async (i = 0) => (await doc()).torsions[i], P = async (id) => (await doc()).points.find((p) => p.id === id);
const lock = (l) => page.click(`#properties button[aria-label="Blocca ${l}"]`), set = async (l, v) => { await page.fill(`#properties input[aria-label^="${l} "]`, v); await page.keyboard.press("Enter"); };
/** un punto della spira, lontano dalle aste */
const at = async (id, deg, r = 22) => { const p = await P(id), [x, y] = await px(p.x, p.y); return [x + r * Math.cos(deg * Math.PI / 180), y - r * Math.sin(deg * Math.PI / 180)]; };
// rifiuti: dove non gira niente, e su un'asta
await load("leva"); await page.keyboard.press("o"); await page.mouse.click(...await px(209.667, 83.466)); assert.match(await toast(), /sta su una cerniera/); assert.equal((await doc()).torsions.length, 0);
// clic sul supporto della leva: nasce adatta alla corsa
await page.mouse.click(...await px(110, 0)); let t = await T(); assert.equal(t.a, null); assert.equal(t.b, "l3"); assert(t.a1 >= 10 && t.am > t.a1); assert.match(await panel(), /Molla di torsione in D/); await shot("torsione-1");
// la leva scende per il peso: antiorario la alza
await page.click("#properties .ideas summary"); await btn("Trova α1 che riduce"); await page.waitForTimeout(200); assert.match(await toast(), /la coppia massima (scende|non scende)/);
await set("K", "300"); await set("αmax", "150"); await btn("Trova α1 che riduce"); await page.waitForTimeout(200); assert.match(await toast(), /la coppia massima scende/); await shot("torsione-2");
// girando la leva cambia α1 e torna con Annulla; bloccata resta
t = await T(); const E = await P("p3"); await page.keyboard.press("v");
await drag([E.x, E.y], [E.x + 8, E.y + 10]); let x = await T(), e2 = await P("p3"), by = (Math.atan2(e2.y, e2.x - 110) - Math.atan2(E.y, E.x - 110)) * 180 / Math.PI; assert(Math.abs(by) > 2); near(x.a1, t.a1 - by, "α1 segue"); await page.keyboard.press("Control+z"); assert.deepEqual(await T(), t);
await page.mouse.click(...await at("p4", 250)); assert.match(await panel(), /Molla di torsione in D/); await btn("Blocca tutti i dati"); assert(await page.isDisabled('#properties input[aria-label^="α1 "]')); assert.equal(await page.locator('#properties button:has-text("Trova")').count(), 0);
t = await T(); await drag([E.x, E.y], [E.x + 8, E.y + 10]); assert.deepEqual(await T(), t); await page.keyboard.press("Control+z");
// ruota e specchia tutto: la freccia non cambia, il verso si specchia
await page.mouse.click(...await at("p4", 250)); await btn("Sblocca tutti"); await page.keyboard.press("Escape"); await page.keyboard.press("Control+a"); t = await T();
await page.keyboard.press("r"); assert.deepEqual(await T(), t); await page.keyboard.press("h"); x = await T(); assert.equal(x.a1, t.a1); assert.equal(x.dir, -t.dir); await page.keyboard.press("Control+z"); await page.keyboard.press("Control+z"); assert.deepEqual(await T(), t);
// Simula: risultati e grafici
await page.click("#btn-sim"); await page.waitForTimeout(300); assert.match(await panel(), /Freccia nel ciclo/i); await page.selectOption("#graph-q", "twist"); await page.waitForTimeout(200); await shot("torsione-sim"); await page.selectOption("#graph-q", "torque"); await page.waitForTimeout(200); await shot("torsione-coppia"); await draw();
// menu, gerarchia e copia
await page.mouse.click(...await at("p4", 250), { button: "right" }); await page.locator("#context-menu >> text=Inverti il verso").click(); assert.equal((await T()).dir, -t.dir); await page.keyboard.press("Control+z");
await page.click("[data-rail=tree]"); await page.locator("#tree .tree-name", { hasText: "Molla MT1" }).click(); assert.match(await panel(), /DATI DELLA MOLLA/i); await page.keyboard.press("Control+d"); assert.match(await toast(), /scegli anche quello/);
await page.keyboard.press("Control+a"); await page.keyboard.press("Control+d"); let d = await doc(); assert.equal(d.torsions.length, 2); assert.equal(d.torsions[1].a1, d.torsions[0].a1); await page.keyboard.press("Control+z");
// tra due aste, dal menu del punto; eliminando un'asta lo dice
await page.keyboard.press("Escape"); const C = await P("p3"); await page.mouse.click(...await px(C.x, C.y), { button: "right" }); await page.locator("#context-menu >> text=Molla di torsione").click(); t = await T(1); assert.deepEqual([t.a, t.b].sort(), ["l2", "l3"]); await shot("torsione-aste");
await page.keyboard.press("Delete"); assert.equal((await doc()).torsions.length, 1); await page.keyboard.press("Control+z"); assert.equal((await doc()).torsions.length, 2);
await page.keyboard.press("Escape"); const B = await P("p2"); await page.mouse.click(...await px((B.x + C.x) / 2, (B.y + C.y) / 2)); await page.keyboard.press("Delete"); assert.equal((await doc()).torsions.length, 1); assert.match(await page.innerText("body"), /va via anche la molla di torsione MT2/); await page.keyboard.press("Control+z");
// sul motore: giri interi
await page.keyboard.press("o"); await page.mouse.click(...await px(0, 0)); await page.waitForTimeout(200); assert.match(await panel(), /giri interi/); await btn("Elimina molla"); assert.equal((await doc()).torsions.length, 2);
assert.deepEqual(errors, []);
await browser.close();
console.log("torsione ok");
