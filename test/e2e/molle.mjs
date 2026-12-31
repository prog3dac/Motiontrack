// Molle nel browser: dati, lucchetti, trascinamento, proposte, Simula, livelli, filtro e gerarchia. Uso: come editor.mjs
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
await page.goto(url); await page.waitForFunction(() => document.body.dataset.ready === "1"); await load("camma"); await shot("molle-1");
await page.click("#btn-sim"); await page.waitForTimeout(300);
await draw();
await page.keyboard.press("w"); await drag([0, 170], [0, 110]);
let d = await doc(); assert.equal(d.springs.length, 1); await page.waitForTimeout(200);
await page.click("#properties .ideas summary"); await btn("Trova Lo che tiene"); await page.waitForTimeout(200); assert.match(await toast(), /il rullo resta appoggiato/); assert.match(await panel(), /Il rullo resta sempre appoggiato/);
const val = (l) => page.inputValue(`#properties input[aria-label^="${l} "]`), lock = (l) => page.click(`#properties button[aria-label="Blocca ${l}"]`), set = async (l, v) => { await page.fill(`#properties input[aria-label^="${l} "]`, v); await page.keyboard.press("Enter"); };
const R = async () => (await doc()).springs[0], near = (a, b, n) => assert(Math.abs(a - b) < 1e-3, `${n}: ${a} ${b}`);
const c0 = await R(), P = async (id) => (await doc()).points.find((p) => p.id === id), sup = await P(c0.a);
const L0 = 60, len = async () => { const d = await doc(), r = d.springs[0], [a, b] = [r.a, r.b].map((i) => d.points.find((p) => p.id === i)); return Math.hypot(a.x - b.x, a.y - b.y); }, body = async () => page.mouse.click(...await px(0, 140));
// trascinando cambia f1, Lo resta
await drag([sup.x, sup.y], [sup.x, sup.y - 5]); let x = await R(); near(x.lo, c0.lo, "Lo resta"); near(x.f1, c0.lo - await len(), "f1 segue"); assert(x.f1 > c0.f1); await page.keyboard.press("Control+z"); assert.deepEqual(await R(), c0);
// f1 scritta sposta il supporto, Lo scritta cambia f1
await body(); await set("f1", "20"); x = await R(); near(x.lo, c0.lo, "Lo resta"); near(await len(), c0.lo - 20, "supporto"); await page.keyboard.press("Control+z");
await body(); await set("Lo", "90"); x = await R(); near(x.f1, 90 - L0, "f1 da Lo"); near(await len(), L0, "fermo");
// solo f1 bloccata: cambia Lo
await lock("f1"); await drag([sup.x, sup.y], [sup.x, sup.y + 10]); x = await R(); near(x.f1, 30, "f1 resta"); near(x.lo, await len() + 30, "Lo segue"); assert(x.lo > 95); await page.keyboard.press("Control+z");
// tutto bloccato: niente cambia, supporto, corpo, frecce, attacco mobile
await body(); await btn("Blocca tutti i dati"); assert.equal(await page.locator('#properties button:has-text("Trova")').count(), 0); assert(await page.isDisabled('#properties input[aria-label^="f1 "]')); const w = await R();
const same = async (n) => { assert.deepEqual(await R(), w, n); near(await len(), L0, n); };
await drag([sup.x, sup.y], [sup.x + 40, sup.y + 5]); await same("supporto"); assert((await P(c0.a)).x > 20); await page.keyboard.press("Control+z");
await drag([0, 140], [30, 150]); await same("corpo"); assert((await P(c0.a)).x > 10); await page.keyboard.press("Control+z");
await body(); await page.keyboard.press("ArrowRight"); await same("frecce"); await page.keyboard.press("Control+z");
const mob = await P(c0.b); await drag([mob.x, mob.y], [mob.x, mob.y + 15]); await same("mobile"); assert((await P(c0.b)).y > mob.y + 5); await page.keyboard.press("Control+z");
// supporto fisso: la modifica non si fa; f1 scritta cambia Lo e lo dice
await page.mouse.click(...await px(sup.x, sup.y)); await page.check('#properties label:has-text("Fisso") input'); await drag([mob.x, mob.y], [mob.x, mob.y + 15]); await same("fisso"); assert.match(await toast(), /Lo e f1 sono bloccate/); assert.equal((await P(c0.b)).y, mob.y);
await body(); await btn("Sblocca tutti"); await set("f1", "25"); near((await R()).lo, 85, "Lo cambia"); assert.match(await toast(), /cambia Lo/); await lock("Lo"); await set("f1", "10"); near((await R()).f1, 25, "rifiutata"); assert.match(await toast(), /sblocca Lo/);
await page.mouse.click(...await px(sup.x, sup.y)); await page.uncheck('#properties label:has-text("Fisso") input'); await body();
await btn("Blocca tutti i dati");
await page.mouse.click(...await px(0, 140));
await page.click("#btn-sim"); await page.selectOption("#graph-q", "spring"); await page.waitForTimeout(300);
// annulla, elimina e supporto che se ne va con la molla
await draw(); const n = (await doc()).points.length;
await page.mouse.click(...await px(0, 140)); await page.keyboard.press("Delete"); d = await doc(); assert.equal(d.springs.length, 0); assert.equal(d.points.length, n - 1);
await page.keyboard.press("Control+z"); assert.equal((await doc()).springs.length, 1);
// leva
await load("leva");
await page.click("#btn-sim"); await page.waitForTimeout(200); await draw();
d = await doc(); const tip = d.points.find((p) => p.trace), piv = d.points.filter((p) => p.kind === "ground")[1], mid = [(tip.x + piv.x) / 2, (tip.y + piv.y) / 2];
await page.keyboard.press("w"); await drag(mid, [mid[0], mid[1] + 90]); assert.equal((await doc()).springs.length, 1);
await type("pull"); await set("K", "0,5"); await lock("K"); await btn("Trova P che riduce"); await page.waitForTimeout(200); assert.match(await toast(), /la coppia massima scende/); await shot("molle-leva");
await page.click("#btn-sim"); await page.selectOption("#graph-q", "torque"); await page.waitForTimeout(300);
// ribalta
await load("ribalta");
await page.keyboard.press("w"); d = await doc(); const tp = d.points.find((p) => p.trace), on = [tp.x * 0.62, tp.y * 0.62]; await drag([on[0] + 10, -110], on); await type("gas"); await btn("Trova F che riduce"); await page.waitForTimeout(200); assert.match(await toast(), /la spinta massima scende/);
d = await doc(); const r = d.springs[0], g = d.points.find((p) => p.id === r.a); await drag([g.x, g.y], [g.x + 40, g.y]); await page.waitForTimeout(300);
d = await doc(); { const r = d.springs[0], [a, b] = [r.a, r.b].map((i) => d.points.find((p) => p.id === i)); await page.mouse.click(...await px((a.x + b.x) / 2, (a.y + b.y) / 2)); } assert.match(await panel(), /L1 lungh. libera/);
{ // gas bloccata: supporto, attacco mobile, corpo e frecce non cambiano la lunghezza; L1 scritta sposta il supporto
  await btn("Blocca tutti i dati"); const w = await R(), G = await P(w.a), M = await P(w.b), L = await len(); near(w.l1, L, "L1"); assert.equal(w.locks.length, 4);
  const same = async (n, moved = true) => { const y = await R(), g = await P(w.a); assert.deepEqual(y, w, n); near(await len(), L, n); if (moved) assert(Math.hypot(g.x - G.x, g.y - G.y) > 1, n); };
  await drag([G.x, G.y], [G.x + 50, G.y - 20]); await same("gas supporto"); await page.keyboard.press("Control+z");
  await drag([(G.x + M.x) / 2, (G.y + M.y) / 2], [(G.x + M.x) / 2 + 30, (G.y + M.y) / 2]); await same("gas corpo"); await page.keyboard.press("Control+z");
  const tip = (await doc()).points.find((p) => p.trace); await drag([tip.x, tip.y], [tip.x - 15, tip.y + 15]); await same("gas leva", false); await page.keyboard.press("Control+z");
  await drag([M.x, M.y], [M.x + 8, M.y + 8]); await same("gas attacco", false); await page.keyboard.press("Control+z");
  await page.mouse.click(...await px((G.x + M.x) / 2, (G.y + M.y) / 2)); await page.keyboard.press("ArrowRight"); await same("gas frecce", false); await page.keyboard.press("Control+z");
  await page.mouse.click(...await px((G.x + M.x) / 2, (G.y + M.y) / 2)); await btn("Sblocca tutti"); await set("L1", "230"); near(await len(), 230, "L1 scritta"); near((await R()).l1, 230, "L1 dato");
}
// tipi, gerarchia, menu e copia
await load("camma"); await page.keyboard.press("w"); await drag([0, 170], [0, 110]);
const seen = () => page.locator("#viewport .m-spring").count(); assert.equal(await seen(), 1);
const types = page.locator("#kind-menu"); await types.locator("summary").click();
await types.getByRole("checkbox", { name: "Molle", exact: true }).uncheck(); assert.equal(await seen(), 0);
await types.getByRole("checkbox", { name: "Molle", exact: true }).check(); await types.locator("summary").click(); assert.equal(await seen(), 1);
await page.click("[data-rail=tree]"); await page.locator("#tree .tree-name", { hasText: "Molla ML1" }).click(); assert.match(await panel(), /DATI DELLA MOLLA/i); await shot("molle-gerarchia");
await page.mouse.click(...await px(0, 140), { button: "right" }); await page.locator("#context-menu >> text=Blocca tutti i dati").click(); assert.equal((await R()).locks.length, 4);
await page.keyboard.press("Control+d"); assert.equal((await doc()).springs.length, 1); assert.match(await toast(), /scegli anche quello/);
await page.keyboard.press("Control+a"); await page.keyboard.press("Control+d"); d = await doc(); assert.equal(d.springs.length, 2); assert.equal(d.springs[1].name, "ML2");
assert.deepEqual(errors, []);
await browser.close();
console.log("molle ok");
