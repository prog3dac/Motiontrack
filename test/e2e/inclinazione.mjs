// Prova del secondo punto libero nell'Editor: trascinamento, quote in X e Y, ritorno al foglio. Uso come editor.mjs
import { createRequire } from "node:module";
import assert from "node:assert/strict";

const { chromium } = createRequire(import.meta.url)("playwright");
const url = process.argv[2] || "http://127.0.0.1:4174/", shots = process.env.SHOTS;
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1440, height: 860 }, deviceScaleFactor: shots ? 2 : 1 })).newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
const shot = async (n) => { if (shots) await page.screenshot({ path: `${shots}/${n}.png` }); };
const frames = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const px = (sel, x, y) => page.evaluate(([s, x, y]) => { const m = document.querySelector(s).getScreenCTM(); return [m.a * x + m.e, m.d * -y + m.f]; }, [sel, x, y]);
const el = (x, y) => px(".el-canvas g", x, y);
const drag = async (a, b) => { await page.mouse.move(...a); await page.mouse.down(); await page.mouse.move((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, { steps: 3 }); await page.mouse.move(...b, { steps: 3 }); await page.mouse.up(); };
const doc = () => page.evaluate(() => JSON.parse(localStorage.getItem("motiontrack.draft")).doc);
const state = () => page.textContent("#el-state"), side = () => page.textContent(".el-side");
const read = async (p) => { await page.keyboard.press("v"); await page.mouse.click(...await el(...p)); const m = (await side()).match(/X (-?[\d.,]+) mm, Y (-?[\d.,]+) mm/); assert.ok(m, await side()); return m.slice(1).map((v) => Number(v.replace(",", "."))); };
const quote = async (a, b, axis, v) => {
  await page.keyboard.press("d"); await page.mouse.click(...await el(...a)); await page.mouse.click(...await el(...b));
  await page.getByLabel("Direzione della quota").selectOption(axis);
  const i = page.getByLabel("Valore della quota"); await i.fill(v); await i.press("Enter"); await frames();
};
const done = () => page.locator("#el-actions button", { hasText: "Fine" }).click();

await page.goto(url);
await page.waitForFunction(() => document.body.dataset.ready === "1");
await page.selectOption("#examples", "quadrilatero"); await page.keyboard.press("Escape");
const d0 = await doc(), bar = d0.links[1], [A, B] = bar.points.map((id) => d0.points.find((p) => p.id === id)), L = Math.hypot(A.x - B.x, A.y - B.y);
const open = async () => { const d = await doc(), [a, b] = bar.points.map((id) => d.points.find((p) => p.id === id)); await page.mouse.dblclick(...await px("#viewport", a.x + (b.x - a.x) * 0.4, a.y + (b.y - a.y) * 0.4)); await frames(); };
await open();
assert.match(await state(), /Manc/);

// il secondo punto si inclina, il primo no
const to = [Math.round(L * 0.6 / 10) * 10, Math.round(L * 0.3 / 10) * 10];
await drag(await el(L, 0), await el(...to));
assert.deepEqual(await read(to), to);
await drag(await el(0, 0), await el(10, 20)); assert.deepEqual(await read([0, 0]), [0, 0]);
await page.keyboard.press("Control+z"); await frames();
const now = await read([L, 0]); assert.ok(Math.abs(now[0] - L) < 0.01 && now[1] === 0, "un solo Annulla");
await page.keyboard.press("Control+y"); await frames();

// quote in X e Y
await quote([0, 0], to, "x", "80");
const pin = await page.evaluate(() => { const c = document.querySelectorAll(".el-canvas .m-pin")[1]; return [Number(c.getAttribute("cx")), -Number(c.getAttribute("cy"))]; });
await quote([0, 0], pin, "y", "15");
assert.deepEqual(await read([80, 15]), [80, 15]);
assert.match(await side(), /L'origine è in/);
await shot("inclinazione-editor");
await done();
const d1 = await doc(), l1 = d1.links[1], [a1, b1] = bar.points.map((id) => d1.points.find((p) => p.id === id));
assert.ok(Math.abs(Math.hypot(a1.x - b1.x, a1.y - b1.y) - Math.hypot(80, 15)) < 1e-5, "lunghezza sul foglio");
assert.ok(Math.abs(l1.sketch.turn - (Math.atan2(15, 80) * 180) / Math.PI) < 1e-6);
await open(); assert.deepEqual(await read([80, 15]), [80, 15]); await done();
assert.deepEqual((await doc()).points, d1.points, "riaprire e chiudere non cambia niente");

assert.deepEqual(errors, []);
await browser.close();
console.log("inclinazione: ok");
