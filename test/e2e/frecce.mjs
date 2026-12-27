// Prova dello spostamento con le frecce della tastiera. Uso come editor.mjs
import { createRequire } from "node:module";
import assert from "node:assert/strict";

const { chromium } = createRequire(import.meta.url)("playwright");
const url = process.argv[2] || "http://127.0.0.1:4174/", shots = process.env.SHOTS;
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1440, height: 860 } })).newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
const draft = () => page.evaluate(() => JSON.parse(localStorage.getItem("motiontrack.draft")).doc);
const key = (k) => page.keyboard.press(k);
const px = (p) => page.evaluate(([x, y]) => { const m = document.querySelector("#viewport").getScreenCTM(); return [m.a * x + m.e, m.d * -y + m.f]; }, [p.x, p.y]);
const near = (p, x, y, msg) => assert.ok(Math.hypot(p.x - x, p.y - y) < 1e-6, `${msg}: ${p.x}, ${p.y} invece di ${x}, ${y}`);

await page.goto(url);
await page.waitForFunction(() => document.body.dataset.ready === "1");
await page.selectOption("#examples", "quadrilatero");
const d0 = await draft(), i = 1, { x, y } = d0.points[i];
const point = async () => (await draft()).points[i];

// senza selezione non succede niente
await key("ArrowRight");
assert.deepEqual((await draft()).points, d0.points);

// un punto: i tre passi, nei quattro versi
await page.mouse.click(...await px(d0.points[i]));
await key("ArrowRight"); await key("ArrowUp"); near(await point(), x + 1, y + 1, "1 mm");
await key("Shift+ArrowRight"); near(await point(), x + 11, y + 1, "Maiusc 10 mm");
await key("Alt+ArrowDown"); await key("Alt+ArrowLeft"); near(await point(), x + 10.9, y + 0.9, "Alt 0,1 mm");
if (shots) await page.screenshot({ path: `${shots}/frecce.png` });
// passi di seguito: un solo Annulla; dopo una pausa ne comincia un altro
await key("Control+z"); near(await point(), x, y, "un solo Annulla per tutta la serie");
await key("Control+y"); near(await point(), x + 10.9, y + 0.9, "Ripeti");
await key("ArrowRight"); await page.waitForTimeout(1100); await key("ArrowRight");
await key("Control+z"); near(await point(), x + 11.9, y + 0.9, "dopo una pausa si annulla a parte");
await key("Control+z"); await key("Control+z"); near(await point(), x, y, "tutto annullato");

// tutto il foglio trasla
await key("Control+a"); await key("Shift+ArrowLeft");
for (const [k, p] of (await draft()).points.entries()) near(p, d0.points[k].x - 10, d0.points[k].y, "tutto selezionato");
await key("Control+z");

// sopra un altro punto non si unisce, e lo dice
await page.selectOption("#examples", "biella"); await key("Escape");
const slider = (await draft()).points, [O, B] = slider;
await page.mouse.click(...await px(B));
await page.locator("#properties").getByLabel("X", { exact: true }).fill(String(O.x + 1)); await key("Enter");
await page.locator("#properties").getByLabel("Y", { exact: true }).fill(String(O.y)); await key("Enter");
await key("ArrowLeft");
assert.equal((await draft()).points.length, slider.length);
assert.match(await page.textContent("#toast"), /non è unito/);
await page.selectOption("#examples", "quadrilatero");

// col mouse: due aste scelte si spostano insieme anche afferrando una cerniera; con un clic si sceglie solo quella
const both = async () => {
  await page.selectOption("#examples", "quadrilatero"); await key("Escape");
  await page.keyboard.down("Shift");
  for (const [a, b] of [[0, 1], [3, 2]]) await page.mouse.click(...await px({ x: (d0.points[a].x + d0.points[b].x) / 2, y: (d0.points[a].y + d0.points[b].y) / 2 }));
  await page.keyboard.up("Shift");
};
for (const grab of [0, 1]) {
  await both();
  const a = await px(d0.points[grab]);
  await page.mouse.move(...a); await page.mouse.down(); await page.mouse.move(a[0] + 40, a[1] - 20, { steps: 4 }); await page.mouse.up();
  const p = (await draft()).points, dx = p[0].x - d0.points[0].x, dy = p[0].y - d0.points[0].y;
  assert.ok(Math.hypot(dx, dy) > 5, "trascinando si muove");
  for (const k of [0, 1, 2, 3]) near(p[k], d0.points[k].x + dx, d0.points[k].y + dy, `insieme, presa la cerniera ${grab}`);
  await key("ArrowRight");
  const q = (await draft()).points;
  for (const k of [0, 1, 2, 3]) near(q[k], p[k].x + 1, p[k].y, "la selezione resta, e le frecce la spostano");
}
await both(); await page.mouse.click(...await px(d0.points[1]));
assert.match(await page.textContent("#properties"), /^\s*Punto B/);
await page.selectOption("#examples", "quadrilatero");

// in un campo le frecce restano al campo
await key("Escape"); await page.mouse.click(...await px(d0.points[i]));
await page.locator("#properties").getByLabel("X", { exact: true }).focus();
await key("ArrowRight"); near(await point(), x, y, "nel campo");

// cerniera con il vincolo Fisso: resta ferma e lo dice
const g = d0.points.find((p) => p.kind === "ground");
await page.mouse.click(...await px(g));
await page.getByLabel(/^Fisso/).check();
await key("ArrowUp");
near((await draft()).points.find((p) => p.id === g.id), g.x, g.y, "Fisso");
assert.match(await page.textContent("#toast"), /vincolo Fisso/);

// camma scelta dai suoi punti: il riferimento nascosto segue il centro, con le frecce e col mouse
await page.selectOption("#examples", "bilanciere-camma"); await key("Escape");
const cam = await draft(), seenPts = cam.points.filter((p) => p.id !== cam.links.find((l) => l.id === cam.cams[0].link).points[1]);
const pickAll = async () => { await key("Escape"); await page.keyboard.down("Shift"); for (const p of (await draft()).points.filter((p) => seenPts.some((q) => q.id === p.id))) await page.mouse.click(...await px(p)); await page.keyboard.up("Shift"); };
const all = async (dx, dy, msg) => { for (const [k, p] of (await draft()).points.entries()) near(p, cam.points[k].x + dx, cam.points[k].y + dy, `${msg}, ${p.name}`); };
await pickAll(); await key("Shift+ArrowRight"); await all(10, 0, "camma con le frecce");
await key("Control+z"); await pickAll();
const g0 = await px(cam.points[3]);
await page.mouse.move(...g0); await page.mouse.down(); await page.mouse.move(g0[0] + 40, g0[1] - 20, { steps: 4 }); await page.mouse.up();
assert.equal(await page.locator("#element:visible").count(), 0, "non si apre l'Editor");
const m0 = (await draft()).points[0], [mx, my] = [m0.x - cam.points[0].x, m0.y - cam.points[0].y];
assert.ok(Math.hypot(mx, my) > 5); await all(mx, my, "camma col mouse");
await key("Control+z");
// una cerniera «Fisso» nella selezione: non si deforma niente, si dice quale e si libera dal pannello
await key("Escape"); await page.mouse.click(...await px(cam.points[0])); await page.getByLabel(/^Fisso/).check();
await key("Control+a"); await key("ArrowRight"); await all(0, 0, "ferma con le frecce");
assert.match(await page.textContent("#toast"), /La cerniera A ha il vincolo Fisso/);
await page.mouse.move(...g0); await page.mouse.down(); await page.mouse.move(g0[0] + 40, g0[1] - 20, { steps: 4 }); await page.mouse.up(); await all(0, 0, "ferma col mouse");
await page.getByRole("button", { name: "Togli Fisso" }).click(); await key("ArrowRight"); await all(1, 0, "liberata");
await page.selectOption("#examples", "quadrilatero"); await key("Escape"); await page.mouse.click(...await px(g)); await page.getByLabel(/^Fisso/).check();

// in Simula le frecce restano ai passi del ciclo
await page.click("#btn-sim"); await key(" ");
const before = await draft(), t0 = await page.inputValue("#scrub");
for (let k = 0; k < 5; k++) await key("ArrowRight");
await key("ArrowUp");
assert.notEqual(await page.inputValue("#scrub"), t0);
assert.deepEqual((await draft()).points, before.points);

// tenendo premuto: quanto pesa un passo sul meccanismo più grande
await page.click("#btn-draw"); await page.selectOption("#examples", "jansen"); await key("Control+a");
const ms = await page.evaluate(() => { const t = performance.now(); for (let k = 0; k < 10; k++) document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true })); return (performance.now() - t) / 10; });
console.log(`un passo su Jansen: ${ms.toFixed(0)} ms`);

assert.deepEqual(errors, []);
await browser.close();
console.log("frecce: ok");
