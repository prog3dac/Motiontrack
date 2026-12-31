// Attrito e smorzatori nel browser: strumento, dati, lucchetti, confronto senza e con, valori di un punto, CSV. Uso: come editor.mjs
import { createRequire } from "node:module";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";

const { chromium } = createRequire(import.meta.url)("playwright");
const url = process.argv[2] || "http://127.0.0.1:4174/", shots = process.env.SHOTS;
const browser = await chromium.launch(), page = await (await browser.newContext({ viewport: { width: 1440, height: 860 }, deviceScaleFactor: shots ? 2 : 1 })).newPage();
page.setDefaultTimeout(5000);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
const shot = async (n) => { if (shots) await page.screenshot({ path: `${shots}/${n}.png` }); };
const doc = () => page.evaluate(() => JSON.parse(localStorage.getItem("motiontrack.draft")).doc);
const px = (x, y) => page.evaluate(([x, y]) => { const m = document.querySelector("#viewport").getScreenCTM(); return [m.a * x + m.e, m.d * -y + m.f]; }, [x, y]);
const panel = () => page.innerText("#properties"), btn = (t) => page.click(`#properties button:has-text("${t}")`);
const set = async (l, v) => { const i = page.getByLabel(l, { exact: true }); await i.fill(v); await i.press("Enter"); };
await page.goto(url); await page.waitForFunction(() => document.body.dataset.ready === "1");
await page.selectOption("#examples", "biella"); await page.waitForTimeout(300);
let d = await doc(); const id = d.guides[0].point, s = d.points.find((p) => p.id === id);

// --- attrito del meccanismo: si accende tra le forze, e il confronto dice quanto costa
assert.doesNotMatch(await panel(), /Attrito nei perni/);
await page.mouse.click(...await px(s.x, s.y)); await set("Resistenza", "200"); await page.keyboard.press("Escape");
assert.doesNotMatch(await panel(), /Diametro dei perni/);
await page.getByLabel("Attrito nei perni e nelle guide").check();
assert.deepEqual((await doc()).friction, { mu: 0.1, d: 10, guide: 0.1, own: [] });
await set("Diametro dei perni", "20"); assert.equal((await doc()).friction.d, 20);
await set("Attrito nelle guide μ", "0,15"); assert.equal((await doc()).friction.guide, 0.15); await shot("attrito-1");
await page.click("#btn-sim"); await page.waitForTimeout(300);
let t = await panel(); assert.match(t, /Attrito e smorzatori/i); assert.match(t, /Energia persa in un ciclo/);
const pair = (t) => t.match(/Coppia massima\s+([\d.,]+) N·m\s+([\d.,]+) N·m/).slice(1).map((x) => Number(x.replace(",", ".")));
{ const [a, b] = pair(t); assert(b > a, `${a} ${b}`); }
await page.click("#btn-draw");

// --- un punto con valori suoi
await page.mouse.click(...await px(s.x, s.y));
await page.getByLabel("Valori diversi in questo punto").check(); await set("Attrito nelle guide μ", "0,005");
assert.equal((await doc()).friction.own[0].guide, 0.005); assert.equal((await doc()).friction.guide, 0.15);
await page.keyboard.press("Escape"); assert.match(await panel(), /Valori diversi in /);

// --- smorzatore: dal corsoio a un supporto nuovo
for (let i = 0; i < 2; i++) await page.click('[data-act="zoom-out"]'); await page.waitForTimeout(150);
await page.keyboard.press("n"); await page.mouse.move(...await px(s.x, s.y)); await page.mouse.down(); await page.mouse.move(...await px(s.x + 60, s.y + 40), { steps: 3 }); await page.mouse.move(...await px(s.x + 160, s.y), { steps: 4 }); await page.mouse.up();
d = await doc(); assert.equal(d.springs.length, 1); assert.equal(d.springs[0].type, "damp"); assert.equal(d.springs[0].name, "SM1");
assert.match(await panel(), /Dati dello smorzatore/i); await set("Cc smorz. in chiusura", "300"); await set("Ca smorz. in apertura", "0"); await shot("attrito-2");
{ const r = (await doc()).springs[0]; assert.deepEqual([r.cc, r.co], [300, 0]); }
assert.match(await panel(), /Forza massima in apertura\s+0,0 N/);
// con i dati bloccati non si allunga, come le molle
await btn("Blocca tutti i dati");
{ const L = async () => { const d = await doc(), [a, b] = [d.springs[0].a, d.springs[0].b].map((i) => d.points.find((p) => p.id === i)); return Math.hypot(a.x - b.x, a.y - b.y); }, was = await L(), b = (await doc()).points.find((p) => p.id === d.springs[0].b);
  await page.keyboard.press("v"); await page.mouse.move(...await px(b.x, b.y)); await page.mouse.down(); await page.mouse.move(...await px(b.x + 30, b.y + 30), { steps: 4 }); await page.mouse.up(); assert(Math.abs(await L() - was) < 1e-3); await page.keyboard.press("Control+z"); }
await page.click("#btn-sim"); await page.waitForTimeout(400); t = await panel(); assert.match(t, /Smorzatore SM1/i); assert.match(t, /Negli smorzatori/); await shot("attrito-3");
const [f] = await Promise.all([page.waitForEvent("download"), (async () => { await page.click("#file-menu summary"); await page.click('#file-menu [data-act="export-csv"]'); })()]);
assert.match(await readFile(await f.path(), "utf8"), /smorzatore SM1 forza \[N\].*potenza persa in attrito \[W\]/);
await page.click("#btn-draw");

// --- spento torna tutto come prima
await page.keyboard.press("Escape"); await page.getByLabel("Attrito nei perni e nelle guide").uncheck(); assert.equal((await doc()).friction, undefined);
await page.keyboard.press("Control+z"); assert.equal((await doc()).friction.own.length, 1);
assert.deepEqual(errors, []);
await browser.close();
console.log("attrito: ok");
