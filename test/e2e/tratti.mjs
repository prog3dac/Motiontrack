// Finestra dei tratti nel browser: tre viste, trascinamento, agganci, velocità costante e raccordi.
import { createRequire } from "node:module";
import assert from "node:assert/strict";

const { chromium } = createRequire(import.meta.url)("playwright");
const url = process.argv[2] || "http://127.0.0.1:4174/", shots = process.env.SHOTS;
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: shots ? 2 : 1 })).newPage();
page.setDefaultTimeout(8000);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
const shot = async (n) => { if (shots) await page.screenshot({ path: `${shots}/${n}.png` }); };
const props = () => page.textContent("#properties");
const draft = () => page.evaluate(() => JSON.parse(localStorage.getItem("motiontrack.draft")).doc);
const set = async (label, v) => { const i = page.getByLabel(label, { exact: true }); await i.fill(String(v)); await i.press("Enter"); };
const near = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) < tol, `${a} invece di ${b}`);
const bar = (name) => page.locator("#laws .tl-bar").getByRole("button", { name, exact: true });
const mid = async (sel) => { const b = await page.locator(sel).first().boundingBox(); assert.ok(b, sel); return [b.x + b.width / 2, b.y + b.height / 2]; };
const node = (lane, i, c = "to") => `#laws .tl-node[data-lane="${lane}"][data-i="${i}"][data-c="${c}"] .area`;
const pull = async (sel, dx, dy, key) => { const [x, y] = await mid(sel); if (key) await page.keyboard.down(key); await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + dx / 2, y + dy / 2, { steps: 3 }); await page.mouse.move(x + dx, y + dy, { steps: 3 }); await page.mouse.up(); if (key) await page.keyboard.up(key); };
const sum = (law) => law.reduce((a, s) => a + s.deg, 0);

await page.goto(url);
await page.waitForFunction(() => document.body.dataset.ready === "1");
await page.selectOption("#examples", "camma");

// --- due camme in fase ---
await page.locator("#canvas").click({ position: { x: 20, y: 20 } });
await page.keyboard.press("Control+a");
await page.keyboard.press("Control+d");
let d = await draft();
assert.equal(d.cams.length, 2);
await page.locator("#canvas").click({ position: { x: 20, y: 20 } });
await page.keyboard.press("d");
assert.ok(await page.isVisible("#laws"));
assert.equal(await page.locator("#laws .tl-curve").count(), 2);
assert.equal(await page.locator("#laws .tl-tab").count(), 2);
await shot("tratti-corsie");

// --- nodo trascinato: durata e alzata; il giro resta di 360° ---
const law0 = (await draft()).cams[0].law;
await pull(node(0, 0), 40, -20, "Alt");
d = await draft();
assert.ok(d.cams[0].law[0].deg > law0[0].deg, "il tratto si allunga");
assert.ok(d.cams[0].law[0].to > law0[0].to, "l'alzata cresce");
near(sum(d.cams[0].law), 360, 1e-3);
assert.deepEqual(d.cams[1].law, law0, "l'altra camma non cambia");
await page.keyboard.press("Control+z");
assert.deepEqual((await draft()).cams[0].law, law0, "un solo annulla");

// --- in fase con l'altra curva: l'aggancio porta il nodo sullo stesso istante ---
await pull(node(0, 0), 60, 0, "Alt");
const [xa] = await mid(node(0, 0)), [xb] = await mid(node(1, 0));
assert.ok(Math.abs(xa - xb) > 20);
await pull(node(0, 0), xb - xa + 4, 0);
const [xc] = await mid(node(0, 0));
near(xc, xb, 0.6);

// --- Esc annulla il trascinamento, Canc toglie il nodo e non l'elemento ---
const before = JSON.stringify(await draft());
{ const [x, y] = await mid(node(0, 0)); await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 50, y, { steps: 3 }); await page.keyboard.press("Escape"); await page.mouse.up(); }
assert.equal(JSON.stringify(await draft()), before);
const n = (await draft()).cams[0].law.length;
{ const [x, y] = await mid(node(0, 0)); await page.mouse.click(x, y); await page.keyboard.press("Delete"); }
d = await draft();
assert.deepEqual([d.cams.length, d.cams[0].law.length], [2, n - 1]);
await page.keyboard.press("Control+z");

// --- doppio clic su un tratto: nodo nuovo ---
{ const b = await page.locator('#laws .tl-hit[data-lane="0"][data-i="0"]').first().boundingBox(); await page.mouse.dblclick(b.x + b.width / 2, b.y + b.height / 2); }
assert.equal((await draft()).cams[0].law.length, n + 1);
await page.keyboard.press("Control+z");

// --- le altre viste ---
await bar("Sovrapposte").click();
assert.equal(await page.locator("#laws .tl-chip").count(), 2);
await page.locator('#laws [data-k="speed"]').check();
await shot("tratti-sovrapposte");
await bar("Ciclogramma").click();
assert.ok(await page.locator("#laws .tl-block").count() >= 8);
const deg1 = (await draft()).cams[0].law[0].deg;
await pull('#laws .tl-edge[data-lane="0"][data-i="0"]', 40, 0, "Alt");
assert.ok((await draft()).cams[0].law[0].deg > deg1);
await shot("tratti-ciclogramma");
await page.keyboard.press("Control+z");
await bar("Corsie").click();

// --- il cursore muove il meccanismo, poi si torna alla posizione disegnata ---
const still = await page.locator("#canvas").innerHTML();
{ const [x, y] = await mid("#laws [data-ruler]"); await page.mouse.click(x, y); }
await page.waitForTimeout(80);
assert.notEqual(await page.locator("#canvas").innerHTML(), still);
await bar("⟲ Come disegnato").click();
await page.waitForTimeout(80);

// --- velocità costante, con i raccordi nei tratti accanto e dentro ---
await page.locator("#laws [data-pick]").first().click();
await page.keyboard.press("Escape");
await page.locator("#laws [data-pick]").first().click();
const cam = () => draft().then((x) => x.cams[0]);
await page.getByLabel(/^Legge del tratto 1/).selectOption("const");
let c = await cam();
assert.ok(c.law[0].ease > 0 || c.law[0].join, "parte senza urto");
await set("Velocità costante del tratto 1", 30);
assert.match(await page.textContent("body"), /non ha abbastanza spazio: si arriva a/);
await set("Velocità costante del tratto 1", 70);
near(Number((await page.getByLabel("Velocità costante del tratto 1", { exact: true }).inputValue()).replace(",", ".")), 70, 0.15);
near(sum((await cam()).law), 360, 1e-3);
assert.match(await props(), /sosta deve restare ferma/);
await page.getByRole("button", { name: "Separa i raccordi in tratti" }).click();
c = await cam();
assert.ok(c.law.length > n, "i raccordi sono tratti");
assert.match(await props(), /Raccordo/);
await shot("tratti-velocita-costante");

// --- traiettoria con due camme ricavate ---
await page.locator('#laws [data-k="speed"]').uncheck();
await page.selectOption("#examples", "traiettoria-camme");
assert.ok(await page.isVisible("#laws"));
assert.equal(await page.locator("#laws .tl-tab").count(), 4, "X, Y e due camme ricavate");
const t0 = (await draft()).motions[0].law;
await page.locator("#laws [data-pick]").first().click();
const laneOf = Number(await page.locator("#laws .tl-node").first().getAttribute("data-lane"));
await pull(node(laneOf, 0, "y"), 0, -12);
const t1 = (await draft()).motions[0].law;
assert.notEqual(t1[0].y, t0[0].y);
assert.equal(t1[0].to, t0[0].to);

// --- percorso nel piano: il punto si trascina in X e Y, i tempi restano ---
const spot = (i) => `#laws .tl-plan [data-node="${i}"] .area`, path = async () => (await draft()).motions[0].law;
await pull(spot(0), 14, -10, "Alt");
let t2 = await path();
assert.ok(t2[0].to > t1[0].to && t2[0].y > t1[0].y);
assert.deepEqual(t2.map((s) => s.time), t1.map((s) => s.time));
await shot("tratti-percorso");
await page.keyboard.press("Control+z");
assert.deepEqual(await path(), t1, "un solo annulla");
// allineato in verticale con la partenza
await pull(spot(0), 3, -10);
near((await path())[0].to, 0);
await page.keyboard.press("Control+z");
// una sosta si sposta intera
const dwell = t1.findIndex((s, i) => i && s.to === t1[i - 1].to && s.y === t1[i - 1].y);
await pull(spot(dwell), 9, 6, "Alt");
t2 = await path();
assert.notEqual(t2[dwell].to, t1[dwell].to);
assert.deepEqual([t2[dwell].to, t2[dwell].y], [t2[dwell - 1].to, t2[dwell - 1].y]);
await page.keyboard.press("Control+z");
// la partenza non si sposta; Esc annulla
await pull(spot(t1.length - 1), 20, 20);
assert.deepEqual(await path(), t1);
{ const [x, y] = await mid(spot(0)); await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 20, y - 20, { steps: 3 }); await page.keyboard.press("Escape"); await page.mouse.up(); }
assert.deepEqual(await path(), t1);
// doppio clic: punto nuovo; Canc lo toglie e il punto del meccanismo resta
{ const b = await page.locator('#laws .tl-plan [data-seg="1"]').boundingBox(); await page.mouse.dblclick(b.x + b.width / 2, b.y + b.height / 2); }
assert.equal((await path()).length, t1.length + 1);
await page.keyboard.press("Delete");
assert.equal((await path()).length, t1.length);
assert.equal((await draft()).motions.length, 1);
await page.keyboard.press("Control+z"); await page.keyboard.press("Control+z");
// frecce
await page.mouse.click(...await mid(spot(0)));
await page.keyboard.press("ArrowRight");
assert.ok((await path())[0].to > t1[0].to);
await page.keyboard.press("Control+z");
await shot("tratti-traiettoria");

// --- finestra: si sposta, si ridimensiona, ricorda la misura e resta nello schermo ---
const box = () => page.locator("#laws").boundingBox();
const hold = async (x, y, dx, dy) => { await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + dx, y + dy, { steps: 4 }); await page.mouse.up(); };
let b0 = await box();
await hold(b0.x + b0.width - 4, b0.y + b0.height - 4, -120, -60);
let b1 = await box();
near(b1.width, b0.width - 120, 2); near(b1.height, b0.height - 60, 2); near(b1.x, b0.x, 1);
const chart = await page.locator("#laws .tl-body svg").boundingBox();
assert.ok(chart.x + chart.width <= b1.x + b1.width, "i grafici seguono la finestra");
await hold(b1.x + 200, b1.y - 3, 0, -80);
let b2 = await box();
near(b2.height, b1.height + 80, 2); near(b2.y + b2.height, b1.y + b1.height, 2);
const grip = await page.locator("#laws .tl-bar h2").boundingBox();
await hold(grip.x + 5, grip.y + 5, 60, -40);
b1 = await box();
near(b1.x, b2.x + 60, 2); near(b1.y, b2.y - 40, 2); near(b1.width, b2.width, 1);
await shot("tratti-finestra");
await page.locator("#laws .tl-bar h2").dblclick();
assert.ok((await box()).width > 1400);
await page.locator("#laws").getByLabel("Riduci").click();
near((await box()).width, b1.width, 1);
await page.reload();
await page.waitForFunction(() => document.body.dataset.ready === "1");
await page.locator("#canvas").click({ position: { x: 20, y: 20 } });
await page.keyboard.press("d");
near((await box()).width, b1.width, 1); near((await box()).x, b1.x, 1);
await hold(b1.x + 8, b1.y + 5, 3000, 3000);
b2 = await box();
assert.ok(b2.x + b2.width <= 1440 && b2.y + b2.height <= 900, "resta nello schermo");
await hold(b2.x - 3, b2.y + 60, 3000, 0);
near((await box()).width, 380, 1);

// --- ogni esempio si apre, e la finestra sparisce in Simula ---
for (const id of await page.$$eval("#examples option", (o) => o.map((x) => x.value).filter(Boolean))) {
  await page.selectOption("#examples", id);
  for (const v of ["Sovrapposte", "Ciclogramma", "Corsie"]) await bar(v).click();
  assert.ok(!/NaN|undefined/.test(await page.innerHTML("#laws")), id);
}
await page.setViewportSize({ width: 820, height: 1100 });
await page.selectOption("#examples", "camma");
await shot("tratti-tablet");
assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "niente scorrimento orizzontale");
await page.setViewportSize({ width: 1440, height: 900 });
await page.locator("#laws").getByLabel("Chiudi").click();
assert.ok(!(await page.isVisible("#laws")));
assert.deepEqual(errors, []);
await browser.close();
console.log("Tratti: ok");
