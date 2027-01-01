// Profilo di velocità: dal pannello del motore, tratti, rampe, chiusura del ciclo, annulla.
import { createRequire } from "node:module";
import assert from "node:assert/strict";

const { chromium } = createRequire(import.meta.url)("playwright");
const url = process.argv[2] || "http://127.0.0.1:4174/", shots = process.env.SHOTS;
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1440, height: 1100 }, deviceScaleFactor: shots ? 2 : 1 })).newPage();
page.setDefaultTimeout(8000);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
const shot = async (n) => { if (shots) await page.screenshot({ path: `${shots}/${n}.png` }); };
const draft = () => page.evaluate(() => JSON.parse(localStorage.getItem("motiontrack.draft")).doc);
const motor = async () => (await draft()).motors[0], props = () => page.textContent("#properties"), toast = () => page.textContent("#toast"), status = () => page.textContent("#status");
const set = async (label, v) => { const i = page.getByLabel(label).first(); await i.fill(String(v)); await i.press("Enter"); };
const near = (a, b, e = 1e-3) => assert.ok(Math.abs(a - b) < e, `${a} invece di ${b}`);

await page.goto(url);
await page.waitForFunction(() => document.body.dataset.ready === "1");
const doc = { format: "motiontrack", version: 2, name: "Profilo", points: [{ id: "p1", name: "A", x: 0, y: 0, kind: "ground", trace: false }, { id: "p2", name: "B", x: 60, y: 0, kind: "free", trace: false }], links: [{ id: "l1", name: "1", points: ["p1", "p2"], shaft: "s1" }], shafts: [{ id: "s1", name: "AL1", at: "p1" }],
  guides: [], slots: [], motors: [{ id: "m1", name: "M1", shaft: "s1", pivot: "p1", link: "l1", rpm: 30 }], cylinders: [], slides: [], motions: [], cams: [], loads: [], gravity: true, variants: [] };
await page.setInputFiles("#file-input", { name: "profilo.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(doc)) });
await page.waitForFunction(() => /Profilo/.test(localStorage.getItem("motiontrack.draft") ?? ""));

await page.getByLabel("Moto", { exact: true }).selectOption("speed");
let m = await motor();
assert.equal(m.plan.type, "speed"); assert.equal(m.law.length, 8); near(m.law[7].to, 360);
assert.match(await props(), /Posizione finale360°/);
await shot("profilo");

// la velocità cambia e il ciclo resta di un giro
await set("Velocità del tratto 5", 60);
m = await motor();
assert.equal(m.plan.steps[4].v, 360); near(m.law[7].to, 360);
// un raccordo troppo lungo non si può fare, e si legge perché
await set("Durata del raccordo 2", 5);
assert.match(await toast(), /rampa 3 non ha spazio/); assert.equal((await motor()).plan.steps[1].time, 0.05);
await page.getByLabel("Si scrive nella rampa 3").selectOption("time");
await set("Durata della rampa 3", 0.4);
near((await motor()).law[2].time, 0.4);

// tratto nuovo: entra già unito agli altri
await page.getByRole("button", { name: "Aggiungi tratto costante" }).click();
assert.equal((await motor()).plan.steps.length, 10);
await set("Velocità del tratto 9", 20);
m = await motor(); near(m.law[8].run[0], 120); near(m.law[9].to, 360);
await page.getByRole("button", { name: /^Togli il tratto 9/ }).click();
assert.equal((await motor()).plan.steps.length, 8);
await page.getByRole("button", { name: /^Togli il tratto 5/ }).click();
assert.match(await toast(), /chiude il ciclo/);

// senza un tratto che chiude il ciclo può non tornare: il rimedio lo rimette
await page.getByLabel("Chiude il ciclo").selectOption("");
assert.equal((await motor()).plan.close, undefined);
await set("Durata del tratto 5", 0.3);
assert.match(await page.textContent("#issues-panel"), /non torna alla partenza/);
await page.click("#status"); await page.locator("#issues .remedy", { hasText: "Chiudi il ciclo a" }).click(); await page.click("#issues-panel header button");
near((await motor()).law[7].to % 360, 0);

// a posizioni restano i nodi, e Annulla riporta il profilo
await page.getByLabel("Moto", { exact: true }).selectOption("law");
m = await motor(); assert.equal(m.plan, undefined); assert.equal(m.law.length, 8); assert.ok(m.law.every((s) => !s.run));
await page.keyboard.press("Control+z");
assert.equal((await motor()).plan.type, "speed");
await page.keyboard.press("d"); await page.waitForSelector("#laws:not([hidden])");
await shot("profilo-tratti");

await page.keyboard.press("d");

// posizionamento: i limiti decidono il tempo
await page.getByLabel("Moto", { exact: true }).selectOption("move");
await set("Velocità limite", 60); await set("Accelerazione limite", 1800); await set("Raccordo dell'accelerazione", 0.1);
const time = (l) => l.reduce((a, s) => a + s.time, 0);
m = await motor(); near(time(m.law), 360 / 360 + 360 / 1800 + 0.1 + 0.5);
assert.match(await props(), /raggiunge 60 g\/min/);
await page.getByRole("button", { name: "Aggiungi spostamento" }).click();
await set("Arrivo dello spostamento 1", 10);
m = await motor(); assert.deepEqual(m.plan.moves.map((x) => x.to), [10, 360]); assert.match(await props(), /arriva solo a/);
await set("Arrivo dello spostamento 2", 300);
await page.click("#status"); await page.locator("#issues .remedy", { hasText: "Aggiungi uno spostamento a 360°" }).click();
assert.deepEqual((await motor()).plan.moves.map((x) => x.to), [10, 300, 360]); await page.click("#issues-panel header button");
await shot("posizionamento");

// camma: un tratto aggiunto non ferma il moto, e la velocità nel nodo si sceglie
await page.getByLabel(/Esempi/).first().selectOption("camma");
await page.waitForFunction(() => JSON.parse(localStorage.getItem("motiontrack.draft")).doc.cams.length === 1);
await page.keyboard.press("Control+a");
await page.locator("#canvas").click({ position: { x: 20, y: 20 } });
await page.locator("#properties").getByText("Legge e misure…").first().click();
await page.getByRole("button", { name: "Aggiungi tratto", exact: true }).click();
const cam = async () => (await draft()).cams[0].law;
let at = (await cam()).findIndex((s) => s.pass === "auto"); assert.ok(at >= 0);
const nodo = page.getByLabel(`Nodo ${at + 1}`, { exact: true });
await nodo.selectOption(""); assert.equal((await cam())[at].pass, undefined);
await page.getByRole("button", { name: "Raccorda tutti i nodi" }).click(); assert.equal((await cam())[at].pass, "auto");
await nodo.selectOption("own"); assert.equal(typeof (await cam())[at].pass, "number");
await set(`Velocità nel nodo ${at + 1}`, 9000); assert.match(await props(), /troppo alta per la sua corsa/);
await page.keyboard.press("Control+z");
await nodo.scrollIntoViewIfNeeded(); await shot("nodi");

assert.deepEqual(errors, []);
await browser.close();
console.log("profilo ok");
