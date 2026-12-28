// Trasmissione flessibile: strumento, pannello, rapporti, motrice, Editor, tasto destro, copia.
import { createRequire } from "node:module";
import assert from "node:assert/strict";

const { chromium } = createRequire(import.meta.url)("playwright");
const url = process.argv[2] || "http://127.0.0.1:4174/", shots = process.env.SHOTS;
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1440, height: 860 }, deviceScaleFactor: shots ? 2 : 1 })).newPage();
page.setDefaultTimeout(8000);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
const shot = async (n) => { if (shots) await page.screenshot({ path: `${shots}/${n}.png` }); };
const draft = () => page.evaluate(() => JSON.parse(localStorage.getItem("motiontrack.draft")).doc);
const props = () => page.textContent("#properties"), toast = () => page.textContent("#toast"), status = () => page.textContent("#status");
const speeds = async () => Object.fromEntries((await draft()).motors.map((m) => [m.link, m.rpm]));
const at = (sel) => (x, y) => page.evaluate(([sel, x, y]) => { const m = document.querySelector(sel).getScreenCTM(); return [m.a * x + m.e, m.d * -y + m.f]; }, [sel, x, y]);
const px = at("#viewport"), ex = at(".el-canvas g");
const click = async (x, y, o) => { await page.waitForTimeout(450); await page.mouse.click(...(await px(x, y)), o); };
const set = async (label, v) => { const f = page.getByLabel(label, { exact: true }); await f.fill(v); await f.press("Enter"); };

// tre manovelle; la prima e la seconda hanno un motore loro. Un supporto è vuoto, per la puleggia da aggiungere nell'Editor
const P = (id, name, x, y, kind = "free") => ({ id, name, x, y, kind, trace: false }), L = (n, ...points) => ({ id: `l${n}`, name: String(n), points });
const old = { format: "motiontrack", version: 1, name: "Tre alberi", points: [P("p1", "A", 0, 0, "ground"), P("p2", "B", 20, 0), P("p3", "C", 120, 0, "ground"), P("p4", "D", 150, 0), P("p5", "E", 60, 110, "ground"), P("p6", "F", 60, 130), P("p7", "G", 80, -60, "ground")], links: [L(1, "p1", "p2"), L(2, "p3", "p4"), L(3, "p5", "p6")],
  guides: [], slots: [], motors: [{ id: "m1", pivot: "p1", link: "l1", rpm: 60 }, { id: "m2", pivot: "p3", link: "l2", rpm: 45 }], cylinders: [], slides: [], motions: [], cams: [], loads: [], gravity: true, variants: [] };
await page.goto(url);
await page.waitForFunction(() => document.body.dataset.ready === "1");
await page.setInputFiles("#file-input", { name: "tre.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(old)) });
await page.waitForFunction(() => /Tre alberi/.test(localStorage.getItem("motiontrack.draft") ?? ""));

// due clic sulle cerniere: il secondo albero perde il suo motore, e lo dice
await page.keyboard.press("b");
await click(20, 0); // il punto mobile non va bene
await click(60, 50);
assert.match(await toast(), /^Una puleggia sta su un albero.*mettilo prima con Supporto a telaio/);
await click(20, 0);
assert.match(await toast(), /^\S+ è un punto mobile\. Una puleggia sta su un albero: scegli un supporto/);
await click(0, 0); await click(120, 0);
assert.match(await toast(), /Trasmissione T1.*Tolto il motore M2: ora il moto arriva dalla trasmissione/);
assert.deepEqual(await speeds(), { l1: 60, l2: 60 });
assert.match(await props(), /Trasmissione T1/);

// i diametri danno il rapporto, il lato il verso
await set("Diametro in C", "80");
assert.deepEqual(await speeds(), { l1: 60, l2: 30 });
await page.getByLabel("Cinghia in C", { exact: true }).selectOption("out");
assert.deepEqual(await speeds(), { l1: 60, l2: -30 });
assert.match(await props(), /0,5, al contrario/);
await page.keyboard.press("Control+z");

// un terzo centro dal foglio
await page.getByRole("button", { name: "Aggiungi un centro" }).click();
await click(60, 110);
assert.equal((await draft()).belts[0].wheels.length, 3);
assert.equal((await draft()).motors.length, 3);
assert.match(await status(), /1 GDL/);
await shot("trasmissione-pannello");

// cambia la motrice: le velocità restano
const before = await speeds();
await page.getByLabel("Motrice", { exact: true }).selectOption({ index: 1 });
assert.deepEqual(await speeds(), before);
assert.equal((await draft()).motors.filter((m) => !m.belt)[0].link, "l2");
await page.keyboard.press("Control+z");

// il pannello di un elemento trascinato rimanda alla trasmissione
await page.keyboard.press("Escape"); await click(140, 0);
assert.match(await props(), /Mosso dalla trasmissione T1 con il motore M1/);
assert.equal(await page.getByLabel("Mossa da un motore", { exact: true }).count(), 0);
await page.getByRole("button", { name: "Apri la trasmissione T1…" }).click();

// Editor: una quota tra i centri sposta la cerniera e quello che c'è montato
await page.getByRole("button", { name: "Apri Editor" }).click();
await page.waitForSelector(".el-canvas");
await shot("trasmissione-editor");
await page.keyboard.press("d");
await page.mouse.click(...(await ex(0, 0))); await page.mouse.click(...(await ex(120, 0)));
await page.getByLabel("Valore della quota").fill("160"); await page.keyboard.press("Enter");
// un centro nuovo con lo strumento Centro: solo su un supporto che c'è già
await page.keyboard.press("Escape"); await page.keyboard.press("f");
await page.mouse.click(...(await ex(80, -20)));
assert.match(await page.textContent(".el-toast"), /Qui non c'è un supporto/);
await page.mouse.click(...(await ex(80, -60)));
assert.match(await page.textContent(".el-side"), /Centro/);
await shot("trasmissione-editor-dopo");
await page.getByRole("button", { name: "Fine, torna al foglio" }).click();
{ const d = await draft(); assert.equal(d.points.find((p) => p.id === "p3").x, 160); assert.ok(Math.abs(d.points.find((p) => p.id === "p4").x - 190) < 1e-6); assert.equal(d.belts[0].wheels.length, 4); assert.equal(d.belts[0].sketch.cons.length, 1); }

// la quota vale anche sul foglio
await page.keyboard.press("Escape");
await page.waitForTimeout(450);
await page.mouse.move(...(await px(160, 0))); await page.mouse.down(); await page.mouse.move(...(await px(200, 0)), { steps: 5 }); await page.mouse.up();
assert.match(await toast(), /Trasmissione T1: le quote tra i centri/);
assert.equal((await draft()).points.find((p) => p.id === "p3").x, 160);

// simulazione
await page.click("#btn-sim");
await page.waitForTimeout(300);
assert.match(await page.textContent("#sim-time"), /s/);
await shot("trasmissione-moto");
await page.click("#btn-draw");

// copia di tutto: la copia ha la sua trasmissione
await page.keyboard.press("Control+a"); await page.keyboard.press("Control+d");
assert.deepEqual((await draft()).belts.map((b) => b.name), ["T1", "T2"]);
await page.keyboard.press("Control+z");

// eliminandola ogni albero tiene la sua velocità con un motore suo
const had = await speeds();
await page.keyboard.press("Escape");
{ const c = (await draft()).belts[0].wheels[1], p = (await draft()).points.find((x) => x.id === c.point); await click(p.x - c.d / 2 + 6, p.y, { button: "right" }); }
await page.locator("[role=menu]").first().getByText("Elimina trasmissione T1").click();
assert.equal((await draft()).belts.length, 0);
assert.deepEqual(await speeds(), had);
assert.ok((await draft()).motors.every((m) => !m.belt));

// sopra una camma la cinghia si sceglie dal bordo, la camma dall'interno
await page.locator("select").filter({ hasText: "Esempi" }).first().selectOption({ label: "Trasmissione flessibile" });
await click(-160, 40);
assert.match(await props(), /Trasmissione T1/);
await click(-140, 10);
assert.match(await props(), /Camma K1/);

assert.deepEqual(errors, []);
await browser.close();
console.log("trasmissione: ok");
