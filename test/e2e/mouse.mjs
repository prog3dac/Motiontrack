// Prova dei tasti del mouse nell'Editor e nello scheletro, uguali a quelli del foglio. Uso come editor.mjs
import { createRequire } from "node:module";
import assert from "node:assert/strict";

const { chromium } = createRequire(import.meta.url)("playwright");
const url = process.argv[2] || "http://127.0.0.1:4174/", shots = process.env.SHOTS;
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 860 }, deviceScaleFactor: shots ? 2 : 1, hasTouch: true });
const page = await context.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
const shot = async (n) => { if (shots) await page.screenshot({ path: `${shots}/${n}.png` }); };
const frames = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const drag = async (a, b, button = "left") => { await page.mouse.move(...a); await page.mouse.down({ button }); await page.mouse.move((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, { steps: 3 }); await page.mouse.move(...b, { steps: 3 }); await page.mouse.up({ button }); };
const px = (sel, x, y) => page.evaluate(([s, x, y]) => { const m = document.querySelector(s).getScreenCTM(); return [m.a * x + m.e, m.d * -y + m.f]; }, [sel, x, y]);
const el = (x, y) => px(".el-canvas g", x, y);
const view = () => page.evaluate(() => { const m = document.querySelector(".el-canvas g").getScreenCTM(); return [m.e, m.f, m.a]; });
const shape = () => page.evaluate(() => [...document.querySelectorAll(".el-canvas path.e-line")].map((p) => p.getAttribute("d").match(/-?[\d.]+/g).map(Number)));
const chosen = () => page.locator(".el-canvas .e-line.sel").count();
const side = () => page.textContent(".el-side"), toast = () => page.textContent(".el-toast");
const near = (a, b, what, tol = 1.5) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < tol, `${what}: ${a} / ${b}`));
const box = page.locator("#context-menu");

await page.goto(url);
await page.waitForFunction(() => document.body.dataset.ready === "1");

// --- scheletro: due linee
await page.click("#file-menu summary"); await page.click('#file-menu [data-act="new"]');
await page.keyboard.press("k"); await frames();
await page.keyboard.press("l");
for (const p of [[-40, 20], [-10, 35], [20, 20], [50, 40]]) await page.mouse.click(...await el(...p));
await page.keyboard.press("v");
assert.equal((await shape()).length, 2);

// dal vuoto: riquadro, e la vista resta ferma
const v0 = await view();
await page.mouse.move(...await el(-60, 60)); await page.mouse.down(); await page.mouse.move(...await el(0, 30), { steps: 3 }); await page.mouse.move(...await el(60, 10), { steps: 3 });
assert.equal(await page.locator(".el-canvas .marquee").count(), 1); await shot("riquadro");
await page.mouse.up();
assert.equal(await page.locator(".el-canvas .marquee").count(), 0);
assert.equal(await chosen(), 2); assert.match(await side(), /2 elementi scelti/, "gli estremi non contano a parte");
assert.deepEqual(await view(), v0);
assert.ok(await page.locator(".el-rules button", { hasText: "Parallele" }).isEnabled());

// spostamento di tutta la selezione, da una linea o da un estremo; un solo Annulla
const s0 = await shape();
await drag(await el(-25, 27.5), await el(-25, 47.5));
let s = await shape(), dy = s[0][1] - s0[0][1];
assert.ok(dy < -10, "si sposta"); s.forEach((l, i) => near(l, s0[i].map((v, j) => (j % 2 ? v + dy : v)), "insieme", 1e-3));
assert.equal(await chosen(), 2);
await page.keyboard.press("Control+z"); assert.deepEqual(await shape(), s0);
await drag(await el(-60, 60), await el(60, 10));
await drag(await el(20, 20), await el(30, 20));
s = await shape(); s.forEach((l, i) => near(l, s0[i].map((v, j) => (j % 2 ? v : v + 10)), "da un estremo", 1e-3));
await page.keyboard.press("Control+z");
// clic senza trascinare su un estremo: resta scelto solo quello
await drag(await el(-60, 60), await el(60, 10)); await page.mouse.click(...await el(20, 20));
assert.equal(await chosen(), 0); assert.match(await side(), /^punto/i);
// lo stesso su una linea già scelta, così il vincolo successivo parte da lei
await drag(await el(-60, 60), await el(60, 10)); await page.mouse.click(...await el(35, 30));
assert.equal(await chosen(), 1);

// Maiusc: il riquadro aggiunge, il clic nel vuoto non toglie; senza Maiusc sì
await page.mouse.click(...await el(-25, 27.5)); assert.equal(await chosen(), 1);
await page.keyboard.down("Shift"); await drag(await el(10, 60), await el(60, 10)); assert.equal(await chosen(), 2);
await page.mouse.click(...await el(-60, 60)); await page.keyboard.up("Shift"); assert.equal(await chosen(), 2);
await page.mouse.click(...await el(-60, 60)); assert.equal(await chosen(), 0);
// anche partendo da un asse
await drag(await el(60, 0), await el(5, 60)); assert.equal(await chosen(), 1);
await page.mouse.click(...await el(-60, 0)); assert.match(await side(), /asse X/);

// tasto centrale e Spazio spostano la vista, non la selezione
await page.mouse.click(...await el(-25, 27.5));
await drag([700, 400], [760, 430], "middle"); let v = await view(); near(v, [v0[0] + 60, v0[1] + 30, v0[2]], "centrale");
await page.keyboard.down(" "); await drag(await el(-25, 27.5), (await el(-25, 27.5)).map((q, i) => q - [60, 30][i])); await page.keyboard.up(" ");
near(await view(), v0, "Spazio"); assert.equal(await chosen(), 1); assert.deepEqual(await shape(), s0);

// a metà di una linea la vista si sposta e la linea continua
await page.keyboard.press("l"); await page.mouse.click(...await el(-40, -20));
await drag([700, 600], [740, 580], "middle");
assert.equal((await shape()).length, 2, "la linea non si conclude"); assert.equal(await page.locator(".e-ghost").count(), 1);
await page.mouse.click(...await el(30, -30)); assert.equal((await shape()).length, 3);
await page.keyboard.press("v");

// una selezione con un punto Fisso non si deforma
await page.mouse.click(...await el(-40, 20)); await page.locator(".el-rules button", { hasText: "Fisso" }).click();
s = await shape();
await drag(await el(-60, 60), await el(60, 10)); await drag(await el(35, 30), await el(35, 50));
assert.deepEqual(await shape(), s); assert.match(await toast(), /non si sposta: punto \d+ è fermo/);
// tasto destro su una selezione: resta
await page.mouse.click(...await el(35, 30), { button: "right" }); assert.match(await box.locator(".cm-title").textContent(), /2 elementi scelti/); await page.keyboard.press("Escape");

// due dita: vista e zoom, senza toccare il disegno
const cdp = await context.newCDPSession(page), touch = (type, ...p) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: p.map(([x, y], id) => ({ x, y, id })) });
v = await view(); s = await shape();
await touch("touchStart", [600, 400]); await touch("touchStart", [600, 400], [700, 400]);
await touch("touchMove", [570, 420], [770, 420]); await touch("touchEnd");
assert.ok(Math.abs((await view())[2] / v[2] - 2) < 0.02, "zoom con due dita"); assert.deepEqual(await shape(), s);
assert.equal(await page.locator(".el-canvas .marquee").count(), 0);
await page.locator("#el-actions button", { hasText: "Fine" }).click();

// --- Editor di un'asta: i due punti di riferimento restano, il resto si elimina
await page.selectOption("#examples", "quadrilatero"); await page.keyboard.press("Escape");
const doc = () => page.evaluate(() => JSON.parse(localStorage.getItem("motiontrack.draft")).doc);
const d0 = await doc(), [A, B] = d0.points, m = await px("#viewport", (A.x + B.x) / 2, (A.y + B.y) / 2);
await page.mouse.dblclick(...m); await frames();
const c = await page.locator(".el-canvas").boundingBox(), P = [c.x + 130, c.y + 130];
await page.keyboard.press("l"); await page.mouse.click(...P); await page.mouse.click(P[0] + 160, P[1] + 50); await page.keyboard.press("v");
const all = [[c.x + 15, c.y + 80], [c.x + c.width - 70, c.y + c.height - 60]];
await drag(...all); assert.match(await side(), /3 elementi scelti/); await shot("riquadro-editor");
s = await shape();
await drag([P[0] + 80, P[1] + 25], [P[0] + 120, P[1] + 90]); assert.deepEqual(await shape(), s); assert.match(await toast(), /è l'origine dell'elemento/);
await page.mouse.click(P[0] + 80, P[1] + 25, { button: "right" });
assert.match(await box.textContent(), new RegExp(`Elimina la selezione \\(${A.name} e ${B.name} restano\\)`)); await page.keyboard.press("Escape");
await page.keyboard.press("Delete"); assert.equal((await shape()).length, 0); assert.match(await toast(), /restano/);
await page.locator("#el-actions button", { hasText: "Fine" }).click();
assert.equal((await doc()).links.length, d0.links.length);

// --- foglio: il tasto centrale non conclude l'asta in corso
const f = await page.locator("#canvas").boundingBox(), e0 = [f.x + 60, f.y + f.height - 90];
await page.keyboard.press("a"); await page.mouse.click(...e0); await page.mouse.move(e0[0] + 60, e0[1] - 60);
const sheet = () => page.evaluate(() => { const q = document.querySelector("#viewport").getScreenCTM(); return [q.e, q.f]; }), w0 = await sheet();
await drag([e0[0] + 100, e0[1] - 60], [e0[0] + 150, e0[1] - 90], "middle");
near(await sheet(), [w0[0] + 50, w0[1] - 30], "foglio");
assert.equal((await doc()).links.length, d0.links.length); 
await page.mouse.click(e0[0] + 200, e0[1] - 60);
assert.equal((await doc()).links.length, d0.links.length + 1);

assert.deepEqual(errors, []);
await browser.close();
console.log("mouse: ok");
