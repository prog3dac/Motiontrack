// Finestra Tratti con i metodi: durate, velocità, arrivi, soste e limite si trascinano; doppio clic, Canc e frecce.
import { createRequire } from "node:module";
import assert from "node:assert/strict";

const { chromium } = createRequire(import.meta.url)("playwright");
const url = process.argv[2] || "http://127.0.0.1:4174/", shots = process.env.SHOTS;
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: shots ? 2 : 1 })).newPage();
page.setDefaultTimeout(5000);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
const shot = async (n) => { if (shots) await page.screenshot({ path: `${shots}/${n}.png` }); };
const motor = () => page.evaluate(() => JSON.parse(localStorage.getItem("motiontrack.draft")).doc.motors[0]);
const near = (a, b, e = 1e-3) => assert.ok(Math.abs(a - b) < e, `${a} invece di ${b}`), toast = () => page.textContent("#toast");
const grip = (i, rate = true) => `#laws .tl-node${rate ? '[data-r="1"]' : ":not([data-r])"}[data-i="${i}"] .area`, line = (i) => `#laws .tl-hit[data-r="1"][data-i="${i}"]`;
const mid = async (sel) => { const b = await page.locator(sel).first().boundingBox(); assert.ok(b, sel); return [b.x + b.width / 2, b.y + b.height / 2]; };
const pull = async (sel, dx, dy, { key, hold } = {}) => { const [x, y] = await mid(sel); if (key) await page.keyboard.down(key); await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + dx / 2, y + dy / 2, { steps: 3 }); await page.mouse.move(x + dx, y + dy, { steps: 3 }); if (hold) await hold(); await page.mouse.up(); if (key) await page.keyboard.up(key); };

await page.goto(url);
await page.waitForFunction(() => document.body.dataset.ready === "1");
const doc = { format: "motiontrack", version: 2, name: "Metodi", points: [{ id: "p1", name: "A", x: 0, y: 0, kind: "ground", trace: false }, { id: "p2", name: "B", x: 60, y: 0, kind: "free", trace: false }], links: [{ id: "l1", name: "1", points: ["p1", "p2"], shaft: "s1" }], shafts: [{ id: "s1", name: "AL1", at: "p1" }],
  guides: [], slots: [], motors: [{ id: "m1", name: "M1", shaft: "s1", pivot: "p1", link: "l1", rpm: 30 }], cylinders: [], slides: [], motions: [], cams: [], loads: [], gravity: true, variants: [] };
await page.setInputFiles("#file-input", { name: "metodi.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(doc)) });
await page.waitForFunction(() => /Metodi/.test(localStorage.getItem("motiontrack.draft") ?? ""));
await page.getByLabel("Moto", { exact: true }).selectOption("speed");
await page.getByRole("button", { name: "Modifica nel grafico…" }).click(); await page.waitForSelector("#laws:not([hidden])");

// --- profilo: la riga della velocità c'è da sola, e lì si alza un tratto costante ---
const first = await motor();
await pull(line(4), 0, -30, { hold: async () => { assert.match(await page.textContent("#laws .tl-tip-text"), /g\/min/); await shot("profilo-trascinato"); } });
let m = await motor();
assert.ok(m.plan.steps[4].v > 180); near(m.plan.steps[4].v / 6, Math.round(m.plan.steps[4].v / 6 * 2) / 2); near(m.law[7].to, 360);
await page.keyboard.press("Control+z"); assert.deepEqual(await motor(), first, "un solo annulla");

// la fine di un tratto ne cambia la durata, anche dalla riga della posizione; il nodo segue il puntatore
const [x0] = await mid(grip(0));
await pull(grip(0), 80, 0, { key: "Alt", hold: async () => near((await mid(grip(0)))[0], x0 + 80, 4) });
m = await motor(); assert.ok(m.plan.steps[0].time > 0.55); near(m.law[7].to, 360);
await pull(grip(0, false), -60, 0, { key: "Alt" }); assert.ok((await motor()).plan.steps[0].time < m.plan.steps[0].time);
// una rampa scritta con l'accelerazione resta così
await pull(grip(2), 40, 0); m = await motor(); assert.ok(m.plan.steps[2].acc < first.plan.steps[2].acc); assert.equal(m.plan.steps[2].time, undefined);
// quello che chiude il ciclo no, e si legge perché
await pull(grip(4), 40, 0); assert.match(await toast(), /chiude il ciclo/); assert.deepEqual(await motor(), m);
// una modifica impossibile si ferma prima, e si legge perché
await pull(grip(1), 500, 0); assert.match(await toast(), /non ha spazio|non può chiudere/);

// Esc annulla; il doppio clic divide, le frecce cambiano, Canc toglie
m = await motor();
{ const [x, y] = await mid(line(4)); await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x, y - 30, { steps: 3 }); await page.keyboard.press("Escape"); await page.mouse.up(); }
assert.deepEqual(await motor(), m);
await page.mouse.dblclick(...await mid(line(4)));
let n = await motor(); assert.equal(n.plan.steps.length, 10); assert.equal(n.plan.close, 6); near(n.law[9].to, 360);
await page.keyboard.press("ArrowUp"); near((await motor()).plan.steps[6].v, n.plan.steps[6].v + 6);
await page.mouse.click(...await mid(line(4))); await page.keyboard.press("ArrowRight"); near((await motor()).plan.steps[4].time, n.plan.steps[4].time + 0.01);
await shot("profilo-diviso");
await page.keyboard.press("Delete"); assert.equal((await motor()).plan.steps.length, 8);

// --- posizionamento: arrivo, sosta e velocità limite ---
await page.getByLabel("Moto", { exact: true }).selectOption("move");
m = await motor();
const arrive = `#laws .tl-node:not([data-r]) .area`;
assert.equal(await page.locator(arrive).count(), 3);
assert.equal(await page.locator(`#laws .tl-limit`).count(), 1, "si muove in un verso solo");
await pull(`#laws .tl-hit[data-kind="limit"]`, 0, 20, { hold: () => shot("limite-trascinato") }); n = await motor(); assert.ok(n.plan.speed < m.plan.speed); near(n.law.at(-1).to, 360);
// il doppio clic mette un arrivo in più, e si sposta
const box = await page.locator(`#laws .tl-hit[data-kind="step"]:not([data-r])`).nth(3).boundingBox();
await page.mouse.dblclick(box.x + box.width / 2, box.y + box.height / 2);
n = await motor(); assert.equal(n.plan.moves.length, 2); assert.ok(n.plan.moves[0].to > 90 && n.plan.moves[0].to < 270);
await pull(`${arrive} >> nth=0`, 0, 25); m = await motor(); assert.ok(m.plan.moves[0].to < n.plan.moves[0].to);
await pull(`${arrive} >> nth=1`, 50, 0, { key: "Alt" }); n = await motor(); assert.ok(n.plan.moves[0].hold > m.plan.moves[0].hold);
// l'ultimo arrivo si aggancia al giro intero
await pull(`${arrive} >> nth=2`, 0, 40, { key: "Alt" }); assert.ok((await motor()).plan.moves[1].to < 350);
{ const [p, q] = (await motor()).plan.moves, y = (await mid(`${arrive} >> nth=0`))[1], z = (await mid(`${arrive} >> nth=2`))[1]; await pull(`${arrive} >> nth=2`, 0, -((360 - q.to) * (y - z)) / (q.to - p.to) + 5); } near((await motor()).plan.moves[1].to, 360);
await shot("posizionamento-trascinato");
for (const v of ["Sovrapposte", "Ciclogramma"]) { await page.getByRole("button", { name: v, exact: true }).click(); await shot(v); }
m = await motor(); await pull("#laws .tl-edge", 40, 0, { key: "Alt" }); assert.ok((await motor()).plan.moves[0].hold > m.plan.moves[0].hold);

// --- due motori in fase: cambiando la durata di uno non hanno più un ciclo comune, ma il grafico sta fermo fino al rilascio ---
const two = structuredClone(doc), law = first.law, plan = first.plan;
two.name = "Due"; two.points.push({ id: "p3", name: "C", x: 200, y: 0, kind: "ground", trace: false }, { id: "p4", name: "D", x: 260, y: 0, kind: "free", trace: false });
two.links.push({ id: "l2", name: "2", points: ["p3", "p4"], shaft: "s2" }); two.shafts.push({ id: "s2", name: "AL2", at: "p3" });
two.motors = [{ ...two.motors[0], law, plan }, { id: "m2", name: "M2", shaft: "s2", pivot: "p3", link: "l2", rpm: 30, law, plan }];
await page.setInputFiles("#file-input", { name: "due.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(two)) });
await page.waitForFunction(() => /"Due"/.test(localStorage.getItem("motiontrack.draft") ?? ""));
await page.getByRole("button", { name: "Corsie", exact: true }).click(); await page.setViewportSize({ width: 1100, height: 1000 });
assert.equal(await page.locator("#laws [data-k=group]").count(), 0);
const top0 = (await page.locator("#laws .tl-body").boundingBox()).y, v0 = (await motor()).plan.steps[4].v;
await pull(line(4), 0, 30, { hold: async () => near((await page.locator("#laws .tl-body").boundingBox()).y, top0) });
assert.ok((await motor()).plan.steps[4].v < v0 - 30); assert.equal(await page.locator("#laws [data-k=group]").count(), 1);

assert.deepEqual(errors, []);
await browser.close();
console.log("metodi ok");
