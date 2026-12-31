// Misure bloccate di cilindri e attuatori nel browser: lucchetti, trascinamento, frecce, stelo dentro e fuori, tasto destro. Uso: come editor.mjs
import { createRequire } from "node:module";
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
const P = async (id) => (await doc()).points.find((p) => p.id === id || p.name === id), C = async () => (await doc()).cylinders[0];
const len = async () => { const c = await C(), a = await P(c.a), b = await P(c.b); return Math.hypot(a.x - b.x, a.y - b.y); };
const drag = async (id, x, y) => { const p = await P(id); await page.mouse.move(...await px(p.x, p.y)); await page.mouse.down(); await page.mouse.move(...await px((p.x + x) / 2, (p.y + y) / 2), { steps: 3 }); await page.mouse.move(...await px(x, y), { steps: 4 }); await page.mouse.up(); };
const near = (a, b, n) => assert(Math.abs(a - b) < 1e-3, `${n}: ${a} ${b}`), toast = () => page.innerText("#toast");
const mid = async () => { const c = await C(), a = await P(c.a), b = await P(c.b); return px(a.x + (b.x - a.x) * 0.35, a.y + (b.y - a.y) * 0.35); };
const pickCyl = async () => { await page.keyboard.press("Escape"); await page.mouse.click(...await mid()); };
const lock = (l) => page.click(`#properties button[aria-label="Blocca ${l}"]`), off = (l) => page.isDisabled(`#properties input[aria-label="${l}"]`), btn = (t) => page.click(`#properties button:has-text("${t}")`);

const pt = (id, x, y, kind = "free") => ({ id: `${id}1`, name: id, x, y, kind, trace: false });
const file = { format: "motiontrack", version: 2, name: "Prova: cilindro bloccato", points: [pt("o", 0, 0, "ground"), pt("b", 100, 0), pt("a", 40, -80, "ground")], links: [{ id: "l1", points: ["o1", "b1"] }], cylinders: [{ id: "c1", name: "C1", a: "a1", b: "b1", stroke: 20, from: "in", program: { delay: 0, out: 1, hold: 0, back: 1, rest: 0, profile: "cycloidal" } }] };
await page.goto(url); await page.waitForFunction(() => document.body.dataset.ready === "1");
await page.setInputFiles("#file-input", { name: "c.motiontrack", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(file)) });
await page.waitForFunction(() => localStorage.getItem("motiontrack.draft")?.includes("cilindro bloccato"));
for (let i = 0; i < 2; i++) await page.click('[data-act="zoom-out"]'); await page.waitForTimeout(150);
// libera: la lunghezza segue il disegno
await drag("b", 100, 20); near(await len(), Math.hypot(60, 100), "libera"); await page.keyboard.press("Control+z"); near(await len(), 100, "annulla");
// bloccata: il supporto segue, e trascinandolo il cilindro gira
await pickCyl(); await lock("la lunghezza"); assert(await off("Lungh. chiuso")); assert(!(await off("Corsa"))); assert.equal(await page.locator("#viewport .m-lock, .m-lock").count(), 1);
await drag("b", 90, 40); let b = await P("b"); near(b.x, 90, "x"); near(b.y, 40, "y"); near(await len(), 100, "supporto segue");
await drag("a", 150, -40); near(await len(), 100, "gira"); b = await P("b"); near(b.x, 90, "leva ferma"); near(b.y, 40, "leva ferma");
await page.mouse.click(...await px(90, 40)); await page.keyboard.press("ArrowUp"); near((await P("b")).y, 41, "freccia"); near(await len(), 100, "freccia"); await page.keyboard.press("Control+z");
// tutte le misure, con lo stelo fuori il cilindro è più lungo della corsa
await pickCyl(); await btn("Blocca tutte le misure"); assert(await off("Corsa")); await shot("pannello");
await page.selectOption('#properties label:has-text("Disegnato con") select', "out"); near(await len(), 120, "aperto"); assert.equal((await C()).length, 120); assert.equal((await C()).from, "out");
await page.selectOption('#properties label:has-text("Disegnato con") select', "in"); near(await len(), 100, "chiuso");
// supporto fisso e leva quotata: non si può, e si legge perché
await page.mouse.click(...await px((await P("a")).x, (await P("a")).y)); await page.getByLabel("Fisso: non si sposta sul foglio").check();
await drag("b", 100, 60); near(await len(), 100, "attorno al supporto"); await page.keyboard.press("Control+z");
await pickCyl(); await page.mouse.click(...await mid(), { button: "right" }); await page.locator("#context-menu >> text=Blocca tutte le misure").click(); assert.equal((await C()).length, undefined); assert.equal((await C()).hold, undefined);
// attuatore: corsa utile
await pickCyl(); await page.selectOption('#properties label:has-text("Tipo") select', "axis"); assert.equal(await page.locator('#properties button[aria-label="Blocca Corsa utile"]').count(), 0);
await page.fill('#properties input[aria-label="Corsa utile massima"]', "30"); await page.keyboard.press("Enter"); await lock("Corsa utile"); assert.equal((await C()).axis.hold, true); await lock("la lunghezza"); assert.match(await page.innerText("#properties"), /Sblocca tutte le misure/); await shot("attuatore");
await btn("Sblocca tutte le misure"); assert.equal((await C()).axis.hold, undefined); assert.equal((await C()).axis.stroke, 30);
await btn("Blocca tutte le misure"); await page.click("#btn-sim"); await page.waitForTimeout(300); await page.click("#btn-draw"); near(await len(), (await C()).length, "dopo Simula");
// anche il supporto della leva fermo e la leva quotata: il messaggio nomina il cilindro
const d = await doc(); d.name = "Prova: tutto fermo"; d.links[0].locked = true; d.version = 2;
await page.setInputFiles("#file-input", { name: "d.motiontrack", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(d)) }); await page.waitForFunction(() => localStorage.getItem("motiontrack.draft")?.includes("tutto fermo"));
const w = await P("b"); await drag("b", w.x - 20, w.y + 20); assert.match(await toast(), /la lunghezza è bloccata/); near((await P("b")).x, w.x, "ferma");
assert.deepEqual(errors, []);
await browser.close();
console.log("cilindri: ok");
